import { HttpsError as FirebaseError } from "firebase-functions/v2/https";
import { describeServerMessage } from "./server-messages";
/** Keep the existing Arabic message and structured recovery details for older clients. */
export class HttpsError extends FirebaseError {
  constructor(...[code,message,details]: ConstructorParameters<typeof FirebaseError>) {
    const localized = describeServerMessage(message);
    super(code,message,localized && (details == null || typeof details === "object" && !Array.isArray(details))
      ? {...details,...localized} : details);
  }
}
