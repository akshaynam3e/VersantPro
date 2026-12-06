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
    button.textContent=busy?'Opening secure checkout…':!signedInUser?'Sign in to continue':!premium?'Payments are not configured yet':premium.active?'Renew for another month':'Continue to PhonePe — ₹79';
  }
  onAuthStateChanged(auth,async user=>{
    signedInUser=user;
    if(!user){premium=null;say('Sign in to check Premium status and continue.');render();return;}
    try{const result=await getStatus();premium=result.data;say(premium.active?`Premium is active until ${new Date(premium.expiresAt).toLocaleDateString()}. Renew manually whenever you are ready.`:'₹79 for one month. Renewal is manual; no automatic charge.');}
    catch(e){premium=null;say('Could not check payment setup right now. Please refresh or try again shortly.');}
    render();
  });
  button.addEventListener('click',async()=>{
    if(!signedInUser){location.assign('login.html');return;}
    if(busy)return;
    busy=true;render();say('Creating a secure ₹79 PhonePe order…');
    try{
      const result=await createOrder();
      const url=result.data?.redirectUrl;
      if(!url||!/^https:\/\//i.test(url))throw new Error('Invalid hosted checkout URL');
      // Redirect itself does not grant access; return page performs server-side status verification.
      window.location.assign(url);
    }catch(error){
      console.error('Checkout initiation failed',error);
      say(error?.code==='functions/unauthenticated'?'Your sign-in expired. Sign in again, then retry.':'Checkout is not available right now. No Premium access was changed. Please try again later.');
      busy=false;render();
    }
  });
  render();
}
