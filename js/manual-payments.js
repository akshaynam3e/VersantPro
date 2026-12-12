import { auth, db } from './firebase.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { addDoc, collection, doc, getDoc, getDocs, limit, query, runTransaction, serverTimestamp, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const paymentPlans={plus:{amount:79,image:'plus-qr.jpg'},pro:{amount:149,image:'pro-qr.jpg'}};
const paymentModal=document.getElementById('manualPaymentModal');
const paymentSelect=document.getElementById('manualPlan');
let paymentCountdownTimer=null;
function startPaymentWindow(plan){
  const config=paymentPlans[plan];if(!config)return;
  const image=document.getElementById('paymentQr'),amount=document.getElementById('paymentQrAmount'),counter=document.getElementById('paymentQrCountdown');
  if(image){image.src=config.image;image.alt=`${plan.toUpperCase()} UPI QR code for ₹${config.amount}`;image.hidden=false;}
  if(amount)amount.textContent=`₹${config.amount}`;
  const message=document.getElementById('paymentMessage');if(message)message.textContent='After payment, enter the transaction ID/UTR and press Activate. This sends an unverified request only.';
  if(paymentCountdownTimer)clearInterval(paymentCountdownTimer);
  const button=document.getElementById('manualPayButton');if(button){button.dataset.expired='false';button.disabled=false;button.textContent='Activate';}
  let seconds=300;
  const draw=()=>{if(counter)counter.textContent=`${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;};draw();
  paymentCountdownTimer=setInterval(()=>{seconds--;draw();if(seconds<=0){clearInterval(paymentCountdownTimer);paymentCountdownTimer=null;if(image)image.hidden=true;if(button){button.dataset.expired='true';button.disabled=true;button.textContent='Payment window expired';}if(message)message.textContent='The on-page QR window ended. Reopen this plan for a fresh five-minute display. If you already paid, reopen the plan and submit the same UTR; approval still requires manual verification.';}},1000);
}
document.querySelectorAll('[data-start-payment]').forEach(button=>button.addEventListener('click',()=>{if(paymentSelect)paymentSelect.value=button.dataset.startPayment;if(paymentModal)paymentModal.hidden=false;startPaymentWindow(button.dataset.startPayment);}));
if(paymentSelect)paymentSelect.addEventListener('change',()=>startPaymentWindow(paymentSelect.value));
const closePaymentModal=document.getElementById('closeManualPayment');
if(closePaymentModal)closePaymentModal.addEventListener('click',()=>{if(paymentModal)paymentModal.hidden=true;if(paymentCountdownTimer){clearInterval(paymentCountdownTimer);paymentCountdownTimer=null;}});

const plans={plus:{amount:79,label:'Plus'},pro:{amount:149,label:'Pro'}};
const form=document.getElementById('manualPaymentForm');
if(form){
  const button=document.getElementById('manualPayButton'),message=document.getElementById('paymentMessage'),select=document.getElementById('manualPlan'),utrInput=document.getElementById('manualUtr');
  let user=null,busy=false,paymentExpired=true;
  const say=text=>message.textContent=text;
  function render(){paymentExpired=button.dataset.expired!=='false';button.disabled=busy||paymentExpired;button.textContent=busy?'Sending activation request…':paymentExpired?'Payment window expired':!user?'Sign in to continue':'Activate';}
  onAuthStateChanged(auth,async current=>{
    user=current;
    if(!user){say('Sign in to submit a payment request.');render();return;}
    try{
      const snap=await getDoc(doc(db,'premiumEntitlements',user.uid));
      if(snap.exists()&&snap.data().expiresAt?.toMillis()>Date.now())say(`${(snap.data().plan||'').toUpperCase()} is active until ${snap.data().expiresAt.toDate().toLocaleDateString()}. You may still submit a renewal.`);
      else say('Pay by UPI, then submit the UTR. Access starts after your request is reviewed.');
    }catch{say('Pay by UPI, then submit the UTR. Access starts after your request is reviewed.');}
    render();
  });
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(!user){location.assign('login.html');return;}if(busy)return;if(button.dataset.expired!=='false'){say('The QR window has expired. Choose the plan again to reopen the QR.');return;}
    const plan=plans[select.value],utr=utrInput.value.trim().toUpperCase();
    if(!plan||!/^[A-Z0-9]{8,32}$/.test(utr)){say('Enter a valid UTR/reference (8–32 letters or numbers).');return;}
    busy=true;render();
    try{
      const prior=await getDocs(query(collection(db,'paymentRequests'),where('uid','==',user.uid),where('utr','==',utr),limit(1)));
      if(!prior.empty){say('This UTR has already been submitted from your account.');return;}
      await addDoc(collection(db,'paymentRequests'),{uid:user.uid,email:user.email||'',name:(user.displayName||user.email?.split('@')[0]||'Learner').slice(0,80),plan:select.value,amount:plan.amount,upiId:'8002836626@fam',utr,status:'submitted',createdAt:serverTimestamp()});
      say('Activation request received and marked UNVERIFIED. Access is not active until the UPI payment is checked and approved.');button.dataset.expired='true';if(paymentCountdownTimer){clearInterval(paymentCountdownTimer);paymentCountdownTimer=null;}if(document.getElementById('paymentQr'))document.getElementById('paymentQr').hidden=true;form.reset();
    }catch(error){console.error(error);say(error?.code==='permission-denied'?'Could not submit. This UTR may already be used, or the security rules are not deployed yet.':'Could not submit right now. Please try again.');}
    finally{busy=false;render();}
  });render();
}

const adminPanel=document.getElementById('manualPaymentsPanel');
if(adminPanel){
  const ADMIN_EMAILS=['versantpro.in@gmail.com','akshaylaheri20@gmail.com'];
  const rows=document.getElementById('paymentRequestRows'),refresh=document.getElementById('refreshPaymentRequests'),note=document.getElementById('paymentAdminMessage');
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const dt=value=>value?.toDate?value.toDate().toLocaleString():'—';
  let current=null,requests=[];
  async function load(){
    if(!current||!ADMIN_EMAILS.includes(current.email))return;
    note.textContent='Loading requests…';
    try{
      const snap=await getDocs(collection(db,'paymentRequests'));
      requests=snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0));render();note.textContent=`Loaded all ${requests.length} payment requests.`;
    }catch(error){console.error(error);note.textContent=`Could not load payment requests (${error?.code||'unknown'}). Check Firestore rules and indexes.`;}
  }
  function render(){
    rows.innerHTML=requests.length?requests.map(r=>`<tr><td>${esc(r.name||'Learner')}<br><small>${esc(r.email)} · ${esc(r.uid)}</small></td><td>${esc(r.plan?.toUpperCase())}</td><td>${esc(r.utr)}</td><td>₹${esc(r.amount)}</td><td>${esc(dt(r.createdAt))}</td><td>${esc(r.status==='submitted'?'UNVERIFIED':r.status?.toUpperCase())}</td><td>${r.status==='submitted'?`<button class="btn teal" data-pay-action="approve" data-id="${esc(r.id)}">Approve</button> <button class="btn danger" data-pay-action="reject" data-id="${esc(r.id)}">Reject</button>`:'—'}</td></tr>`).join(''):'<tr><td colspan="7"><div class="empty">No payment requests yet.</div></td></tr>';
  }
  async function approve(r){
    if(!confirm(`Confirm that ₹${r.amount} for ${r.plan.toUpperCase()} was received, and approve this request?`))return;
    const expiresAt=new Date();expiresAt.setMonth(expiresAt.getMonth()+1);
    const requestRef=doc(db,'paymentRequests',r.id),entitlementRef=doc(db,'premiumEntitlements',r.uid),utrRef=doc(db,'paymentReferences',r.utr);
    await runTransaction(db,async tx=>{
      const fresh=await tx.get(requestRef);
      if(!fresh.exists()||fresh.data().status!=='submitted')throw new Error('This request is no longer pending. Refresh and review it again.');
      const lock=await tx.get(utrRef);if(lock.exists())throw new Error('This UTR was already used on another request.');
      tx.update(requestRef,{status:'approved',approvedBy:current.email,approvedAt:serverTimestamp(),transactionRef:r.utr});
      tx.set(utrRef,{requestId:r.id,uid:r.uid,createdAt:serverTimestamp()});
      tx.set(entitlementRef,{uid:r.uid,plan:r.plan,amount:r.amount,startedAt:serverTimestamp(),expiresAt,requestId:r.id,transactionRef:r.utr,updatedBy:current.email});
    });
    note.textContent='Approved; entitlement granted for one month.';
  }
  async function reject(r){
    if(!confirm(`Reject the ${r.plan.toUpperCase()} payment request from ${r.email}?`))return;
    await runTransaction(db,async tx=>{const fresh=await tx.get(doc(db,'paymentRequests',r.id));if(!fresh.exists()||fresh.data().status!=='submitted')throw new Error('This request is no longer pending.');tx.update(doc(db,'paymentRequests',r.id),{status:'rejected',reviewedBy:current.email,reviewedAt:serverTimestamp()});});
    note.textContent='Request rejected.';
  }
  rows.addEventListener('click',async event=>{const b=event.target.closest('[data-pay-action]');if(!b)return;const r=requests.find(x=>x.id===b.dataset.id);if(!r)return;b.disabled=true;try{if(b.dataset.payAction==='approve')await approve(r);else await reject(r);await load();}catch(error){console.error(error);note.textContent=error?.message||'Review could not be saved. Check permissions and refresh.';b.disabled=false;}});
  refresh.addEventListener('click',load);
  onAuthStateChanged(auth,user=>{current=user;if(user&&ADMIN_EMAILS.includes(user.email)){adminPanel.hidden=false;load();}else if(adminPanel)adminPanel.hidden=true;});
}
