import { createServerClient } from "./supabase/server";

/** The signed-in user, verified with the auth server, or null. */
export async function getUser(): Promise<{ id: string; email?: string } | null> {
  const supabase = await createServerClient();
  const { data } = await supabase.auth.getUser();
  return data.user ? { id: data.user.id, email: data.user.email } : null;
}

/** Like getUser, but throws a 401 response when nobody is signed in. */
export async function requireUser() {
  const user = await getUser();
  if (!user) throw Response.json({ error: "unauthorized" }, { status: 401 });
  return user;
}
