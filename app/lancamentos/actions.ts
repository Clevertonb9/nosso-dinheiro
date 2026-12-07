"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function createTransaction(formData: FormData) {
  const salaryMode = formData.get("salary_mode") === "1";
  const fixedKind = String(formData.get("fixed_kind") ?? "");
  const kind = salaryMode ? "income" : ["income", "expense"].includes(fixedKind)
    ? fixedKind
    : String(formData.get("kind") ?? "");
  const description = salaryMode ? "Salário" : String(formData.get("description") ?? "").trim();
  const rawAmount = String(formData.get("amount") ?? "").trim().replace(",", ".");
  const amount = Number(rawAmount);
  const occurredOn = String(formData.get("occurred_on") ?? "");
  const status = String(formData.get("status") ?? "paid");
  const visibility = salaryMode ? "private" : String(formData.get("visibility") ?? "shared");
  const notes = String(formData.get("notes") ?? "").trim();

  if (!["income", "expense"].includes(kind) || !description || description.length > 160 ||
      !Number.isFinite(amount) || amount <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(occurredOn) ||
      !["paid", "pending"].includes(status) || !["shared", "private"].includes(visibility)) {
    redirect("/lancamentos?error=dados-invalidos");
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: membership, error: membershipError } = await supabase
    .from("couple_memberships")
    .select("couple_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (membershipError || !membership) redirect("/casal?error=espaco-nao-encontrado");

  const { error } = await supabase.from("financial_transactions").insert({
    couple_id: membership.couple_id,
    owner_user_id: user.id,
    kind,
    description,
    amount,
    occurred_on: occurredOn,
    status,
    visibility,
    notes: notes || (salaryMode ? "Renda individual" : null),
    paid_at: status === "paid" ? new Date().toISOString() : null,
  });

  if (error) redirect("/lancamentos?error=nao-foi-possivel-salvar");
  redirect("/lancamentos?saved=1");
}

export async function markTransactionPaid(formData: FormData) {
  const id = String(formData.get("id") ?? "").trim();
  if (!id) redirect("/lancamentos?error=nao-foi-possivel-atualizar");

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: membership } = await supabase.from("couple_memberships")
    .select("couple_id").eq("user_id", user.id).maybeSingle();
  if (!membership) redirect("/casal");

  const { error } = await supabase.from("financial_transactions")
    .update({ status: "paid", paid_at: new Date().toISOString() })
    .eq("id", id)
    .eq("couple_id", membership.couple_id)
    .eq("kind", "expense")
    .eq("status", "pending");

  if (error) redirect("/lancamentos?error=nao-foi-possivel-atualizar");
  redirect("/lancamentos?paid=1");
}

export async function deleteTransaction(formData: FormData) {
  const id = String(formData.get("id") ?? "").trim();
  if (!id) redirect("/lancamentos?error=nao-foi-possivel-excluir");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: membership } = await supabase.from("couple_memberships")
    .select("couple_id").eq("user_id", user.id).maybeSingle();
  if (!membership) redirect("/casal");
  const { error } = await supabase.from("financial_transactions")
    .delete().eq("id", id).eq("couple_id", membership.couple_id);
  if (error) redirect("/lancamentos?error=nao-foi-possivel-excluir");
  redirect("/lancamentos?deleted=1");
}
