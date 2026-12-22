const {spawnSync}=require('node:child_process');
// آخر فحصين: عزل الإسطبلات في القواعد (كل مجموعة بين إسطبلين) وفي وظائف الخادم الحقيقية (كل عملية).
for(const script of ['scripts/rules-check.cjs','scripts/feedback-backend-check.cjs','scripts/feed-batches-backend-check.cjs','scripts/services-rules-check.cjs',
  // إسطبلي (مراجعة الأمان ٥ ديسمبر): العزل بين ملاك الإسطبل الواحد (خيل، دفعات، نشاط، طلبات، وجبات، collectionGroup).
  'scripts/owner-isolation-rules-check.cjs',
  // إسطبلي (M2، ٥ ديسمبر): الموظف لا يقرأ من العضويات إلا مالكي الخيل والزوار.
  'scripts/member-privacy-rules-check.cjs','scripts/isolation-rules-check.cjs','scripts/isolation-server-check.cjs',
  // إسطبلي (المرحلة ٣): طبقات ما قبل الدخول — القواعد (العام يقرأ النسخة العامة وحدها) ووظائف الخادم الحقيقية.
  'scripts/layers-rules-check.cjs','scripts/layers-server-check.cjs',
  // إسطبلي: معاينة رابط صفحة الإسطبل على وظيفة الخادم الحقيقية (منشور/غير منشور/موقوف، الترميز، الصور).
  'scripts/link-preview-check.cjs',
  // إسطبلي: إصلاحات مراجعتي الأمان والمنطق (الحدود، الصفة قبل القراءة، الدعوات، المغادرة، البيانات التجريبية).
  'scripts/abuse-server-check.cjs',
  // إسطبلي: شروط وأحكام الإسطبل (النسخ، بوابة الموافقة، سجل الموافقات) وبيانات التسجيل الجديدة.
  'scripts/terms-server-check.cjs','scripts/account-deletion-check.cjs']){
  const run=spawnSync(process.execPath,[script],{stdio:'inherit',env:process.env});
  if(run.status!==0)process.exit(run.status||1);
}
