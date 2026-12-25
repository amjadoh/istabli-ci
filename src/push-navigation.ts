export type PushOpen = { userId: string; stableId: string; page: string; entityId?: string; inviteToken?: string; /** «1»: محفوظ في صفحة «الإشعارات». */ inbox?: string };
/** إسطبلي (D-127): إشعار وصل والتطبيق مفتوح: أندرويد لا يعرضه، فيُعرض داخل التطبيق. المحفوظ في إشعارات الإسطبل المفتوح نفسه يعرضه صندوقه
 *  (freshAlert)، فلا يتكرر. وإشعار حساب آخر لا يُعرض. */
export const showsForegroundPush = (target: PushOpen, session: { uid: string; current: string | null | undefined; ready: boolean }) =>
  !!session.uid && target.userId === session.uid && !(target.inbox === "1" && session.ready && target.stableId === session.current);
/** إسطبلي (D-127): أحدث تنبيه غير مقروء وصل بعد أول قراءة للصندوق (`seen`: معرّفات ما سبق، وnull قبل أول قراءة). القديم لا يُعرض كأنه جديد. */
export function freshAlert<T extends { id: string; read: boolean; createdAt: string }>(seen: ReadonlySet<string> | null, rows: T[], now: number): T | undefined {
  if (!seen) return undefined;
  return rows.filter((x) => !x.read && !seen.has(x.id) && now - Date.parse(x.createdAt) < 600000)
    .sort((x, y) => String(y.createdAt).localeCompare(String(x.createdAt)))[0];
}

/** A notification is a navigation hint. Membership and screen access still come from the active session. */
export function pushDestination(target: PushOpen, session: {
  uid: string; current: string | null | undefined; memberships: { id: string }[];
  ready: boolean; role?: string; /** يفتح صندوق البلاغات: مفتاح «messages». */ messages?: boolean;
}) {
  if (!session.uid) return { action: "wait" } as const;
  if (target.userId !== session.uid) return { action: "discard" } as const;
  if (target.page === "invite") {
    if (!/^(?:[A-Za-z0-9_-]{43}|addressed-[a-f0-9]{64})$/.test(target.inviteToken || "")) return { action: "discard" } as const;
    return { action: "invite", path: "/i/" + target.inviteToken } as const;
  }
  if (!session.memberships.some(member => member.id === target.stableId)) return { action: "wait" } as const;
  if (session.current !== target.stableId) return { action: "switch" } as const;
  if (!session.ready) return { action: "wait" } as const;
  const staff = session.role === "admin" || session.role === "employee";
  switch (target.page) {
    case "bookings":
    case "schedule":
      if (session.role === "visitor") return { action: "open", page: "bookings" } as const;
      return { action: "open", page: "services", tab: staff ? "bookings" : "mine" } as const;
    case "income":
      if (session.role === "owner" || session.role === "viewer") return { action: "open", page: "income" } as const;
      break;
    case "feedback":
      if (staff && session.messages) return { action: "feedback" } as const;
      break;
    case "notifications":
      return { action: "open", page: "notifications" } as const;
    case "collections":
      if (staff) return { action: "open", page: "income" } as const;
      break;
    case "inventory":
      if (staff) return { action: "open", page: "inventory" } as const;
      break;
    case "my_requests":
      if (["owner","viewer","visitor"].includes(session.role || "")) return { action: "open", page: "requests" } as const;
      break;
    case "requests":
      if (staff) return { action: "open", page: "requests" } as const;
      break;
    case "members":
      if (session.role === "admin") return { action: "open", page: "members" } as const;
  }
  return { action: "discard" } as const;
}
