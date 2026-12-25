// إسطبلي (D-124، قرار أمجد ٢٢ ديسمبر): الخدمة الشهرية صارت تبدأ من تاريخ بدئها، لا من بداية احتساب الإيواء. السجلات المسجلة قبل القرار
// بلا `startDate` تبقى على حسابها (تتبع الإيواء)، واختبارات الجولة ٣١ تفحص هذا الحساب بالذات. لذلك تُنشئ خدماتها هنا كما كانت تُحفظ
// قبل القرار: الأمر نفسه ثم حذف تاريخ البدء. حساب التاريخ الجديد في d124-service-start.test.ts.
import { applyCommand, type Actor, type Command, type Row, type State } from "../functions/src/domain";
export function legacyServiceCommand(s: State, a: Actor, c: Command, now?: string): State {
  const next = applyCommand(s, a, c, now);
  // وأساس الشهر المفتوح المحفوظ يحمل نسخة من الخيل، فتُحذف منه كذلك.
  for (const h of [...next.horses, ...next.financialPeriods.filter((p) => !p.closed).flatMap((p) => (p.basis?.horses || []) as Row[])]) for (const e of (h.services || []) as Row[])
    e.history = e.history.map(({ startDate: _d, startSetOn: _s, ...x }: Row) => x);
  return next;
}
