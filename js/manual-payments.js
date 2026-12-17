import { auth, db } from './firebase.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { collection, doc, getDoc, getDocs, runTransaction, serverTimestamp, setDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const paymentPlans={plus:{amount:79,image:'plus-qr.jpg'},pro:{amount:149,image:'pro-qr.jpg'}};
const paymentModal=document.getElementById('manualPaymentModal');
const paymentSelect=document.getElementById('manualPlan');
let paymentCountdownTimer=null;
let activePlan='free',planCheckFailed=false;
const tierRank={free:0,plus:1,pro:2};
function renderPlanButtons(){
  const plus=document.querySelector('[data-start-payment="plus"]'),pro=document.querySelector('[data-start-payment="pro"]');
  if(plus){plus.textContent=activePlan==='pro'?'Included with Pro':activePlan==='plus'?'Renew Plus':'Choose Plus';plus.disabled=planCheckFailed||activePlan==='pro';}
  if(pro){pro.textContent=activePlan==='pro'?'Renew Pro':activePlan==='plus'?'Upgrade to Pro':'Choose Pro';pro.disabled=planCheckFailed;}
  if(paymentSelect){const option=paymentSelect.querySelector('option[value="plus"]');if(option)option.disabled=activePlan==='pro';if(activePlan==='pro')paymentSelect.value='pro';}
}
function startPaymentWindow(plan){
  const config=paymentPlans[plan];if(!config)return;
  const image=document.getElementById('paymentQr'),amount=document.getElementById('paymentQrAmount'),counter=document.getElementById('paymentQrCountdown');
  if(image){image.src=config.image;image.alt=`${plan.toUpperCase()} UPI QR code for ₹${config.amount}`;image.hidden=false;}
  if(amount)amount.textContent=`₹${config.amount}`;
  const message=document.getElementById('paymentMessage');if(message)message.textContent='After payment, enter the transaction ID/UTR and press Activate. This sends an unverified request only.';
  if(paymentCountdownTimer)clearInterval(paymentCountdownTimer);
  const button=document.getElementById('manualPayButton');if(button){button.disabled=false;button.textContent='Activate';}
  let seconds=300;
  const draw=()=>{if(counter)counter.textContent=`${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;};draw();
  paymentCountdownTimer=setInterval(()=>{seconds--;draw();if(seconds<=0){clearInterval(paymentCountdownTimer);paymentCountdownTimer=null;if(image)image.hidden=true;if(button){button.disabled=false;button.textContent='Activate';}if(message)message.textContent='The QR display expired after five minutes. If you already paid, you can still submit the UTR; the request stays unverified until manually checked.';}},1000);
}
document.querySelectorAll('[data-start-payment]').forEach(button=>button.addEventListener('click',()=>{if(planCheckFailed)return;const plan=button.dataset.startPayment;if(activePlan==='pro'&&plan==='plus')return;if(paymentSelect)paymentSelect.value=plan;if(paymentModal)paymentModal.hidden=false;startPaymentWindow(plan);}));
if(paymentSelect)paymentSelect.addEventListener('change',()=>{if(activePlan==='pro'&&paymentSelect.value==='plus'){paymentSelect.value='pro';const message=document.getElementById('paymentMessage');if(message)message.textContent='Pro already includes Plus. Renew Pro to keep your full access.';}startPaymentWindow(paymentSelect.value);});
const closePaymentModal=document.getElementById('closeManualPayment');
if(closePaymentModal)closePaymentModal.addEventListener('click',()=>{if(paymentModal)paymentModal.hidden=true;if(paymentCountdownTimer){clearInterval(paymentCountdownTimer);paymentCountdownTimer=null;}});

const plans={plus:{amount:79,label:'Plus'},pro:{amount:149,label:'Pro'}};
const form=document.getElementById('manualPaymentForm');
if(form){
  const button=document.getElementById('manualPayButton'),message=document.getElementById('paymentMessage'),select=document.getElementById('manualPlan'),utrInput=document.getElementById('manualUtr');
  let user=null,busy=false;
  const say=text=>message.textContent=text;
  const memberStatus=document.getElementById('membershipCheckStatus');
  function render(){button.disabled=busy||!user||planCheckFailed;button.textContent=busy?'Sending activation request…':!user?'Sign in to continue':'Activate';}
  let initialPlanCheckFinished=false;
  const planCheckTimeout=window.setTimeout(()=>{
    if(initialPlanCheckFinished)return;
    initialPlanCheckFinished=true;planCheckFailed=true;
    if(memberStatus){const retry=document.createElement('button');retry.type='button';retry.textContent='Retry';retry.addEventListener('click',()=>location.reload());memberStatus.replaceChildren(document.createTextNode('Plan check timed out. Check your connection and retry. Payment is paused until your current plan is verified. '),retry);}
    say('Plan check timed out. Refresh to try again; payment is paused until your current plan is verified.');renderPlanButtons();render();
  },12000);
  onAuthStateChanged(auth,async current=>{
    if(initialPlanCheckFinished)return;
    user=current;activePlan='free';planCheckFailed=false;
    if(!user){initialPlanCheckFinished=true;clearTimeout(planCheckTimeout);if(memberStatus)memberStatus.textContent='Free plan selected. Sign in to send a Plus or Pro payment request.';say('Sign in to submit a payment request.');renderPlanButtons();render();return;}
    try{
      const snap=await getDoc(doc(db,'premiumEntitlements',user.uid));
      if(initialPlanCheckFinished)return;
      const data=snap.exists()?snap.data():null,expiry=data?.expiresAt?.toDate?data.expiresAt.toDate():new Date(data?.expiresAt);
      if(data&&['plus','pro'].includes(data.plan)&&Number.isFinite(expiry.getTime())&&expiry.getTime()>Date.now()){activePlan=data.plan;if(memberStatus)memberStatus.textContent=`${data.plan.toUpperCase()} is active until ${expiry.toLocaleDateString()}. Pro includes Plus; approved renewals extend remaining access.`;say(`${data.plan.toUpperCase()} is active until ${expiry.toLocaleDateString()}. Choose a renewal or upgrade.`);}
      else{if(memberStatus)memberStatus.textContent='Free plan. Choose Plus or Pro, or continue with free practice.';say('Pay by UPI, then submit the UTR. Access starts after your request is reviewed.');}
    }catch(error){if(initialPlanCheckFinished)return;console.error('Could not confirm current plan before checkout',error?.code||error);planCheckFailed=true;if(memberStatus){const retry=document.createElement('button');retry.type='button';retry.textContent='Retry';retry.addEventListener('click',()=>location.reload());memberStatus.replaceChildren(document.createTextNode('We could not confirm your current plan. Payment is paused to prevent a duplicate or incorrect renewal. '),retry);}say('Your current plan could not be verified, so payment requests are paused to prevent an incorrect renewal. Refresh to retry.');}
    initialPlanCheckFinished=true;clearTimeout(planCheckTimeout);
    renderPlanButtons();render();
  });
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(!user){location.assign('login.html');return;}if(busy)return;
    if(planCheckFailed){say('Your current plan could not be verified. Refresh this page and try again before submitting a payment request.');return;}
    if(activePlan==='pro'&&select.value==='plus'){say('Pro already includes Plus. Choose Pro to renew; a Plus payment cannot reduce your access.');return;}
    const plan=plans[select.value],utr=utrInput.value.trim().toUpperCase();
    if(!plan||!/^[A-Z0-9]{8,32}$/.test(utr)){say('Enter a valid UTR/reference (8–32 letters or numbers).');return;}
    busy=true;render();
    try{
      const requestId=`${user.uid}_${utr}`;
      const requestRef=doc(db,'paymentRequests',requestId);
      await setDoc(requestRef,{uid:user.uid,email:user.email||'',name:(user.displayName||user.email?.split('@')[0]||'Learner').slice(0,80),plan:select.value,amount:plan.amount,upiId:'8002836626@fam',utr,status:'submitted',createdAt:serverTimestamp()});
      say('Activation request received and marked UNVERIFIED. Access is not active until the UPI payment is checked and approved.');if(paymentCountdownTimer){clearInterval(paymentCountdownTimer);paymentCountdownTimer=null;}if(document.getElementById('paymentQr'))document.getElementById('paymentQr').hidden=true;form.reset();if(activePlan==='pro')select.value='pro';
    }catch(error){console.error(error);say(error?.code==='permission-denied'?'This UTR may already have a request, or your account could not submit it. Refresh and try again; premium access still requires admin approval.':'Could not submit right now. Please try again.');}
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
    const requestRef=doc(db,'paymentRequests',r.id),entitlementRef=doc(db,'premiumEntitlements',r.uid),utrRef=doc(db,'paymentReferences',r.utr);
    await runTransaction(db,async tx=>{
      const fresh=await tx.get(requestRef);
      if(!fresh.exists()||fresh.data().status!=='submitted')throw new Error('This request is no longer pending. Refresh and review it again.');
      const lock=await tx.get(utrRef);if(lock.exists())throw new Error('This UTR was already used on another request.');
      const existingEntitlement=await tx.get(entitlementRef),old=existingEntitlement.exists()?existingEntitlement.data():null,oldExpiry=old?.expiresAt?.toDate?old.expiresAt.toDate():new Date(old?.expiresAt);
      const oldActive=old&&['plus','pro'].includes(old.plan)&&Number.isFinite(oldExpiry.getTime())&&oldExpiry.getTime()>Date.now();
      const effectivePlan=oldActive&&tierRank[old.plan]>tierRank[r.plan]?old.plan:r.plan;
      const base=oldActive?oldExpiry:new Date();
      const expiresAt=new Date(base),day=expiresAt.getUTCDate();expiresAt.setUTCDate(1);expiresAt.setUTCMonth(expiresAt.getUTCMonth()+1);const lastDay=new Date(Date.UTC(expiresAt.getUTCFullYear(),expiresAt.getUTCMonth()+1,0)).getUTCDate();expiresAt.setUTCDate(Math.min(day,lastDay));
      tx.update(requestRef,{status:'approved',approvedBy:current.email,approvedAt:serverTimestamp(),transactionRef:r.utr});
      tx.set(utrRef,{requestId:r.id,uid:r.uid,createdAt:serverTimestamp()});
      tx.set(entitlementRef,{uid:r.uid,plan:effectivePlan,purchasePlan:r.plan,amount:r.amount,startedAt:serverTimestamp(),expiresAt,requestId:r.id,transactionRef:r.utr,updatedBy:current.email});
    });
    note.textContent=`Approved. ${r.plan.toUpperCase()} payment recorded; any active plan time was preserved, and Pro access cannot be downgraded.`;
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
