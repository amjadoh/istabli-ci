/** إسطبلي (C-26): نص «إرسال إشعار» ونوعه: `template` النص الذي وضعه النوع المختار، و`asked` نوع اختير والنص مكتوب فينتظر «تجاهل ما كتبته؟». */
export type MessageDraft = { body: string; template: string; asked: string | null };
export const EMPTY_MESSAGE: MessageDraft = { body: "", template: "", asked: null };
/** نص النوع كما هو في الرسالة، ومنه يعدّل المرسل. */
export const withTemplate = (text: string): MessageDraft => ({ body: text, template: text, asked: null });
/** «نوع الرسالة»: يضع نصه في رسالة فارغة أو لم يغيّر المرسل نصها، وغيرها يُسأل عنه. كان يمسح المكتوب، ولو بالرجوع إلى «اختر نصًا لتعديله». */
export const chooseTemplate = (draft: MessageDraft, text: string): MessageDraft => !draft.body.trim() || draft.body === draft.template ? withTemplate(text) : { ...draft, asked: text };
/** كتابة في الرسالة: من يكتب والسؤال مفتوح أبقى نصه، ورسالة أُفرغت بلا نوع. */
export const typeMessage = (draft: MessageDraft, body: string): MessageDraft => ({ body, template: body.trim() ? draft.template : "", asked: null });
