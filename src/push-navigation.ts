export type PushOpen = { userId: string; stableId: string; page: string; entityId?: string; inviteToken?: string };

/** A notification is a navigation hint. Membership and screen access still come from the active session. */
export function pushDestination(target: PushOpen, session: {
  uid: string; current: string | null | undefined; memberships: { id: string }[];
  ready: boolean; role?: string;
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
      if (session.role === "admin") return { action: "feedback" } as const;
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
