import { auth } from './firebase.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';

const title=document.getElementById('statusTitle'),message=document.getElementById('statusMessage'),ref=document.getElementById('orderReference'),button=document.getElementById('checkAgain');
if(title&&message&&ref&&button){
  const params=new URLSearchParams(location.search),orderId=params.get('orderId')||'',functions=getFunctions(undefined,'us-central1');
  const check=orderId?httpsCallable(functions,'checkPremiumOrder'):null;
  let user=null,busy=false;
  ref.textContent=orderId?`Order reference: ${orderId}`:'No order reference was provided. You can still check your current Premium access.';
  function render(){button.disabled=busy||!user;button.textContent=busy?'Checking securely…':'Check payment status';}
  async function run(){
    if(busy||!user)return;
    busy=true;render();title.textContent='Checking your payment';message.textContent='Checking the order directly with PhonePe. Please do not start another payment yet.';
    try{
      if(check){
        const {data}=await check({merchantOrderId:orderId});
        if(data.state==='COMPLETED'){title.textContent='Premium is active';message.textContent=`Payment verified. Premium is active until ${data.premiumUntil?new Date(data.premiumUntil).toLocaleDateString():'the end of your current entitlement period'}.`;}
        else if(data.state==='FAILED'||data.state==='EXPIRED'){title.textContent='Payment was not completed';message.textContent='PhonePe reports that this order did not complete. You can safely return to Premium and start a new checkout if you wish.';}
        else{title.textContent='Payment is still pending';message.textContent='PhonePe has not confirmed completion yet. Wait briefly, then check again. If you left checkout, the result can still be recovered here.';}
      }else{
        const getPremium=httpsCallable(functions,'getPremiumStatus'),{data}=await getPremium();
        title.textContent=data.active?'Premium is active':'No pending order found';message.textContent=data.active?`Premium is active until ${new Date(data.expiresAt).toLocaleDateString()}.`:'Return to the Premium page to start a checkout, or use the order link from your checkout return.';
      }
    }catch(e){
      title.textContent=e?.code==='functions/permission-denied'?'Use the account that started checkout':'We could not confirm the payment yet';
      message.textContent=e?.code==='functions/permission-denied'?'This order belongs to a different account. Sign into the original account to recover Premium.':'The status check failed temporarily. No access was granted based on the redirect alone. Try again shortly; if PhonePe charged you, keep the order reference and contact support.';
    }
    busy=false;render();
  }
  button.addEventListener('click',run);
  onAuthStateChanged(auth,async u=>{user=u;render();if(!u){title.textContent='Sign in to recover payment';message.textContent='Please sign into the same VersantPro account that started this payment. Your order reference will remain in this URL.';return;}await run();});
  render();
}
