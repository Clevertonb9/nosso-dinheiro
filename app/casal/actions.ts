"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function createCouple(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  if (!name) redirect("/casal?error=nome-obrigatorio");

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data, error } = await supabase.rpc("create_couple", { p_name: name });
  if (error) redirect("/casal?error=nao-foi-possivel-criar");
  redirect("/casal?created=1");
}

export async function createInvite() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: membership, error: membershipError } = await supabase
    .from("couple_memberships")
    .select("couple_id")
    .eq("user_id", user.id)
    .eq("role", "owner")
    .maybeSingle();

  if (membershipError || !membership) redirect("/casal?error=espaco-nao-encontrado");

  const { data: code, error } = await supabase.rpc("create_couple_invite", {
    p_couple_id: membership.couple_id,
  });

  if (error || !code) redirect("/casal?error=nao-foi-possivel-gerar-convite");
  redirect("/casal?invite=" + encodeURIComponent(code));
}

export async function joinCouple(formData: FormData) {
  const code = String(formData.get("code") ?? "").trim().toUpperCase();
  if (!/^[A-F0-9]{12}$/.test(code)) redirect("/casal?error=codigo-invalido");

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { error } = await supabase.rpc("join_couple_by_code", { p_code: code });
  if (error) redirect("/casal?error=codigo-invalido-ou-expirado");
  redirect("/?joined=1");
}
