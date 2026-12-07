"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const colors = ["#FFD93D","#6CB4EE","#FF9FB2","#9AD29A","#A99BEA","#FFA45B","#C5A3FF","#D6EBFF"];
const emojis = ["🛒","🏠","🎬","🍕","🚗","💊","💅","🐾","🎁","💰","✨","💻","🛍️","📚","☕","🐶","💛","🎮"];

export async function saveCategory(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const kind = String(formData.get("kind") ?? "");
  const icon = String(formData.get("icon") ?? "💛");
  const color = String(formData.get("color") ?? "#FFD93D");
  const id = String(formData.get("id") ?? "");
  const returnToRaw = String(formData.get("return_to") ?? "");
  const returnTo = returnToRaw.startsWith("/lancamentos") ? returnToRaw : "/categorias";
  const fromLaunch = returnToRaw.startsWith("/lancamentos");
  if (!name || name.length > 60 || !["expense","income","both"].includes(kind) ||
      !emojis.includes(icon) || !colors.includes(color)) redirect(fromLaunch ? `${returnTo}&error=categoria-invalida` : "/categorias?error=dados-invalidos");

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: membership } = await supabase.from("couple_memberships").select("couple_id")
    .eq("user_id", user.id).maybeSingle();
  if (!membership) redirect("/casal");
  const values = { name, kind, icon, color, couple_id: membership.couple_id, created_by: user.id };
  const result = id
    ? await supabase.from("categories").update({name,kind,icon,color}).eq("id",id).eq("couple_id",membership.couple_id).eq("created_by",user.id)
    : await supabase.from("categories").insert(values);
  if (result.error) redirect(fromLaunch ? `${returnTo}&error=nao-salvou` : "/categorias?error=nao-salvou");
  redirect(fromLaunch ? `${returnTo}&savedCategory=1` : "/categorias?saved=1");
}

export async function deleteCategory(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: membership } = await supabase.from("couple_memberships").select("couple_id")
    .eq("user_id", user.id).maybeSingle();
  if (!membership) redirect("/casal");
  const { error } = await supabase.from("categories").update({is_active:false})
    .eq("id",id).eq("couple_id",membership.couple_id).eq("created_by",user.id);
  if (error) redirect("/categorias?error=nao-excluiu");
  redirect("/categorias?deleted=1");
}
