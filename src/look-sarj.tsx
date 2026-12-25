/** إسطبلي (T-141): خياطة السرج حول بطاقة الرقم الأهم. واحدة في الشاشة. زخرفة لا يقرؤها القارئ. */
export const Stitch = () => <svg className="sj-stitch" width="0" height="0" aria-hidden="true" focusable="false"><rect width="100%" height="100%" rx="9" /></svg>;

/** حجم الرقم الكبير بعدد خاناته، بثلاث درجات ثابتة. لا حجم يتبع عرض المربع (D-133: أندرويد يضربه في خط الجوال). */
export const bigSize = (text: string) => { const n = text.replace(/[^\d.,−-]/g, "").length; return n <= 8 ? "sj-l" : n <= 10 ? "sj-m" : "sj-s"; };
