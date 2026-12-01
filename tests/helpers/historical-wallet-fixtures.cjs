// TEST ONLY. Seed pre-retirement records independently of the retired public APIs.
// Wallet source accounting still goes through the real transactional ledger.
const assert = require('node:assert/strict');
async function seedHistoricalWithdrawal(x, form) {
  const id = form.get('requestId'), amount = Number(form.get('amount')) * 100;
  const key = `wallet:withdrawal:v1:u:${id}`;
  await x.wallet.walletTransaction(async tx => {
    assert.ok(!await tx.setting.findUnique({where:{key}}));
    await x.wallet.changeWalletFunds(tx, 'u', {operationId:`fixture:historical-hold:${id}`,amount,direction:'DEBIT',earningsOnly:true,description:'Test-only pre-retirement earnings hold'});
    await tx.setting.create({data:{key,value:JSON.stringify({version:1,id,userId:'u',amount,number:form.get('number'),status:'HELD',createdAt:'2026-01-01T00:00:00.000Z'})}});
    const active = 'wallet:withdrawal-active:v1:u';
    const prior = await tx.setting.findUnique({where:{key:active}});
    assert.ok(!prior?.value, 'fixture must not replace an active historical hold');
    if(prior) await tx.setting.update({where:{key:active},data:{value:key}});
    else await tx.setting.create({data:{key:active,value:key}});
  });
}
async function seedHistoricalTeacherPurchase(x) {
  assert.equal(x.r.ownerId,'v');
  const amount = x.r.metadata.pricePaisa, split = x.commerce.revenueSplit(amount);
  const purchasedAt='2026-01-01T00:00:00.000Z';
  await x.wallet.walletTransaction(async tx => {
    if(amount) {
      await x.wallet.changeWalletFunds(tx,'u',{operationId:`market-buy:u:${x.id}`,amount,direction:'DEBIT',description:'Test-only pre-retirement purchase'});
      await x.wallet.changeWalletFunds(tx,'v',{operationId:`market-sale:u:${x.id}`,amount:split.sellerAmount,direction:'CREDIT',source:'earnings',description:'Test-only historical seller revenue'});
    }
    const purchase={version:1,buyerId:'u',paperId:x.id,sellerId:'v',title:x.r.metadata.title,amount,...split,snapshot:structuredClone(x.r.snapshot),snapshotHash:x.r.snapshotHash,revision:x.r.revision,purchasedAt,institution:''};
    x.commerce.validatePurchase(JSON.stringify(purchase),'u',x.id);
    await tx.setting.create({data:{key:x.commerce.purchaseKey('u',x.id),value:JSON.stringify(purchase)}});
    if(amount) await tx.setting.create({data:{key:`market:platform:v1:u:${x.id}`,value:JSON.stringify({buyerId:'u',sellerId:'v',paperId:x.id,amount,...split,at:purchasedAt})}});
  });
}
module.exports={seedHistoricalWithdrawal,seedHistoricalTeacherPurchase};
