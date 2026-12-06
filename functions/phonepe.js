const {onCall,onRequest,HttpsError}=require('firebase-functions/v2/https');
const {defineSecret,defineString}=require('firebase-functions/params');
const {getFirestore,FieldValue,Timestamp}=require('firebase-admin/firestore');
const {StandardCheckoutClient,StandardCheckoutPayRequest,Env}=require('@phonepe-pg/pg-sdk-node');
const {randomUUID}=require('crypto');
const db=getFirestore();

const phonepeClientId=defineSecret('PHONEPE_CLIENT_ID');
const phonepeClientSecret=defineSecret('PHONEPE_CLIENT_SECRET');
const phonepeClientVersion=defineString('PHONEPE_CLIENT_VERSION',{default:'1'});
const phonepeWebhookUsername=defineSecret('PHONEPE_WEBHOOK_USERNAME');
const phonepeWebhookPassword=defineSecret('PHONEPE_WEBHOOK_PASSWORD');
const phonepeEnv=defineString('PHONEPE_ENV',{default:'sandbox'});
const redirectBase=defineString('PREMIUM_REDIRECT_BASE',{default:'https://versantpro.in/payment-return.html'});
const AMOUNT_PAISE=7900;
const paymentSecrets=[phonepeClientId,phonepeClientSecret];
function client(){
  const mode=phonepeEnv.value();
  if(!['sandbox','production'].includes(mode))throw new Error('PHONEPE_ENV must be sandbox or production');
  return StandardCheckoutClient.getInstance(phonepeClientId.value(),phonepeClientSecret.value(),Number(phonepeClientVersion.value()),mode==='production'?Env.PRODUCTION:Env.SANDBOX);
}
function authUid(req){if(!req.auth)throw new HttpsError('unauthenticated','Sign in to continue.');return req.auth.uid;}
function addCalendarMonth(date){const d=new Date(date),day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+1);d.setUTCDate(Math.min(day,new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()));return d;}

async function reconcile(orderId,uid){
  const orderRef=db.doc(`billingOrders/${orderId}`),snap=await orderRef.get();
  if(!snap.exists)throw new HttpsError('not-found','Payment order not found.');
  const order=snap.data();if(uid&&order.uid!==uid)throw new HttpsError('permission-denied','This payment order belongs to another account.');
  if(order.state==='COMPLETED')return{state:'COMPLETED',premiumUntil:order.premiumUntil?.toDate?.().toISOString()||null};
  if(order.state==='CREATING')return{state:'PENDING'};
  let status;try{status=await client().getOrderStatus(orderId);}catch(e){console.error('PhonePe status lookup failed',e?.message);throw new HttpsError('unavailable','Payment status is temporarily unavailable. Please retry.');}
  const state=String(status?.state||'PENDING');
  if(state==='COMPLETED'){
    if(Number(status?.amount)!==AMOUNT_PAISE){await orderRef.set({state:'REVIEW',statusCheckedAt:FieldValue.serverTimestamp(),reportedAmountPaise:Number(status?.amount)||null},{merge:true});throw new HttpsError('failed-precondition','Payment requires support review; Premium was not activated.');}
    const entitlementRef=db.doc(`premiumEntitlements/${order.uid}`);let expiresAt;
    await db.runTransaction(async tx=>{
      const [fresh,ent]=await Promise.all([tx.get(orderRef),tx.get(entitlementRef)]);
      if(fresh.data()?.state==='COMPLETED'){expiresAt=fresh.data().premiumUntil?.toDate?.();return;}
      const now=new Date(),prior=ent.exists?ent.data().expiresAt?.toDate?.():null;expiresAt=addCalendarMonth(prior&&prior>now?prior:now);
      tx.set(entitlementRef,{uid:order.uid,status:'active',plan:'monthly_manual',amountPaise:AMOUNT_PAISE,startedAt:ent.exists?ent.data().startedAt||FieldValue.serverTimestamp():FieldValue.serverTimestamp(),expiresAt:Timestamp.fromDate(expiresAt),updatedAt:FieldValue.serverTimestamp(),lastOrderId:orderId},{merge:true});
      tx.set(orderRef,{state:'COMPLETED',phonepeOrderId:status.order_id||null,premiumUntil:Timestamp.fromDate(expiresAt),completedAt:FieldValue.serverTimestamp(),statusCheckedAt:FieldValue.serverTimestamp()},{merge:true});
    });
    return{state:'COMPLETED',premiumUntil:expiresAt?.toISOString()||null};
  }
  if(state==='FAILED'||state==='EXPIRED')await orderRef.set({state,statusCheckedAt:FieldValue.serverTimestamp(),failureCode:String(status?.errorCode||'').slice(0,80)},{merge:true});
  else await orderRef.set({state:'PENDING',statusCheckedAt:FieldValue.serverTimestamp()},{merge:true});
  return{state:state==='FAILED'||state==='EXPIRED'?state:'PENDING'};
}

exports.createPremiumOrder=onCall({region:'us-central1',secrets:paymentSecrets},async req=>{
  const uid=authUid(req),id=`VP${Date.now()}${randomUUID().replace(/-/g,'').slice(0,16)}`,ref=db.doc(`billingOrders/${id}`);
  await ref.create({uid,merchantOrderId:id,amountPaise:AMOUNT_PAISE,currency:'INR',plan:'monthly_manual',state:'CREATING',createdAt:FieldValue.serverTimestamp()});
  try{
    const redirectUrl=`${redirectBase.value()}?orderId=${encodeURIComponent(id)}`;
    const pay=StandardCheckoutPayRequest.builder().merchantOrderId(id).amount(AMOUNT_PAISE).redirectUrl(redirectUrl).build();
    const response=await client().pay(pay);if(!response?.redirectUrl)throw new Error('Missing PhonePe checkout URL');
    await ref.set({state:'PENDING',expiresAt:response.expireAt||null,updatedAt:FieldValue.serverTimestamp()},{merge:true});
    return{merchantOrderId:id,redirectUrl:response.redirectUrl};
  }catch(e){console.error('PhonePe order creation failed',e?.message);await ref.set({state:'INITIATION_FAILED',updatedAt:FieldValue.serverTimestamp()},{merge:true});throw new HttpsError('unavailable','Checkout could not be started. No payment was confirmed; try again later.');}
});
exports.checkPremiumOrder=onCall({region:'us-central1',secrets:paymentSecrets},async req=>{
  const uid=authUid(req),id=String(req.data?.merchantOrderId||'');
  if(!/^VP[0-9]{10,}[a-f0-9]{8,20}$/.test(id))throw new HttpsError('invalid-argument','Invalid payment order.');
  return reconcile(id,uid);
});
exports.getPremiumStatus=onCall({region:'us-central1'},async req=>{
  const uid=authUid(req),snap=await db.doc(`premiumEntitlements/${uid}`).get(),data=snap.exists?snap.data():null,expiresAt=data?.expiresAt?.toDate?.()||null;
  return{active:!!expiresAt&&expiresAt>Date.now(),expiresAt:expiresAt?.toISOString()||null,plan:data?.plan||null};
});
exports.phonepeWebhook=onRequest({region:'us-central1',secrets:[...paymentSecrets,phonepeWebhookUsername,phonepeWebhookPassword]},async(req,res)=>{
  if(req.method!=='POST'){res.status(405).send('Method not allowed');return;}
  try{
    const authorization=String(req.get('Authorization')||''),body=Buffer.isBuffer(req.rawBody)?req.rawBody.toString('utf8'):'';
    const callback=client().validateCallback(phonepeWebhookUsername.value(),phonepeWebhookPassword.value(),authorization,body);
    const id=String(callback?.payload?.originalMerchantOrderId||'');if(!id){res.status(200).send('Ignored');return;}
    const snap=await db.doc(`billingOrders/${id}`).get();if(!snap.exists){console.warn('Verified callback for unknown order');res.status(200).send('Acknowledged');return;}
    await reconcile(id,snap.data().uid);res.status(200).send('OK');
  }catch(e){console.error('PhonePe callback rejected or reconciliation deferred',e?.message);res.status(401).send('Invalid callback or temporary reconciliation failure');}
});
