import { language, t } from "./i18n";
import { alertTextFor, type AlertTexts } from "../functions/src/alerts";
import { ReportDialog } from "./report-dialog";
import { displayDate } from "./format";

export type FeedbackAlert = { kind: string; title: string; body: string; createdAt: string; texts?: Partial<AlertTexts>; inquiry?: boolean; question?: string; answer?: string };
/** إسطبلي (D-127، العطل 12): ما يفتحه الضغط على تنبيه الرد: سؤال الزائر ورد الإسطبل بنصه، أو البلاغ الذي حُلّ. */
export function FeedbackReplyBody({ alert }: { alert: FeedbackAlert }) {
  return <>
    {alert.question && <><h3>{alert.inquiry ? t("yourQuestion") : t("yourReport")}</h3><p className="feedback-note-text"><bdi dir="auto">{alert.question}</bdi></p></>}
    {alert.answer ? <><h3>{t("stableAnswer")}</h3><p className="feedback-note-text"><bdi dir="auto">{alert.answer}</bdi></p></>
      : <p>{alertTextFor(alert, language).body}</p>}
    <p className="muted small">{displayDate(alert.createdAt)}</p>
  </>;
}
export function FeedbackReply({ alert, close }: { alert: FeedbackAlert; close: () => void }) {
  return <ReportDialog title={alertTextFor(alert, language).title} close={close}><FeedbackReplyBody alert={alert}/></ReportDialog>;
}
