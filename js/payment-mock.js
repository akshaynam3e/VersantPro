import { auth } from './firebase.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';

const button=document.getElementById('openMockCheckout');
const message=document.getElementById('paymentMessage');
const root=document.getElementById('mockCheckoutRoot');
if(button&&message&&root){
  const functions=getFunctions(undefined,'us-central1');
  const createOrder=httpsCallable(functions,'createPremiumOrder');
  const getStatus=httpsCallable(functions,'getPremiumStatus');
  let signedInUser=null, premium=null, busy=false;
  function say(text){message.textContent=text;}
  function render(){
    button.disabled=busy||!!signedInUser&&!premium;
    button.textContent=busy?'Opening secure checkout…':!signedInUser?'Sign in to continue':!premium?'Payment is not available yet':premium.active?'Renew for another month':'Continue to payment';
  }
  onAuthStateChanged(auth,async user=>{
    signedInUser=user;
    if(!user){premium=null;say('Sign in to choose Plus.');render();return;}
    try{const result=await getStatus();premium=result.data;say(premium.active?`Plus is active until ${new Date(premium.expiresAt).toLocaleDateString()}. Renew manually whenever you are ready.`:'One month of Plus. Renew manually whenever you choose.');}
    catch(e){premium=null;say('Could not check payment setup right now. Please refresh or try again shortly.');}
    render();
  });
  button.addEventListener('click',async()=>{
    if(!signedInUser){location.assign('login.html');return;}
    if(busy)return;
    busy=true;render();say('Opening secure payment…');
    try{
      const result=await createOrder();
      const url=result.data?.redirectUrl;
      if(!url||!/^https:\/\//i.test(url))throw new Error('Invalid hosted checkout URL');
      // Redirect itself does not grant access; return page performs server-side status verification.
      window.location.assign(url);
    }catch(error){
      console.error('Checkout initiation failed',error);
      say(error?.code==='functions/unauthenticated'?'Your sign-in expired. Sign in again, then retry.':'Checkout is not available right now. Your access has not changed. Please try again later.');
      busy=false;render();
    }
  });
  render();
}
