"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function registerSettlementPayment(formData: FormData) {
  const transactionId = String(formData.get("transaction_id") ?? "");

  const payeeId = String(formData.get("payee_user_id") ?? "");
  const amount = Number(String(formData.get("amount") ?? "").replace(",", "."));
  if (!transactionId || !payeeId || !Number.isFinite(amount) || amount <= 0) {
    redirect("/acerto?error=dados-invalidos");
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const payerId = user.id;
  if (payerId === payeeId) redirect("/acerto?error=dados-invalidos");
  const { data: membership } = await supabase.from("couple_memberships").select("couple_id")
    .eq("user_id", user.id).maybeSingle();
  if (!membership) redirect("/casal");

  const { data: transaction } = await supabase.from("financial_transactions")
    .select("id,amount,visibility,kind").eq("id", transactionId)
    .eq("couple_id", membership.couple_id).eq("kind", "expense")
    .eq("visibility", "shared").maybeSingle();
  if (!transaction) redirect("/acerto?error=conta-nao-encontrada");

  const [{ data: shares }, { data: payments }] = await Promise.all([
    supabase.from("expense_shares").select("member_user_id,planned_amount")
      .eq("transaction_id", transactionId).eq("couple_id", membership.couple_id),
    supabase.from("expense_payments").select("payer_user_id,amount")
      .eq("transaction_id", transactionId).eq("couple_id", membership.couple_id),
  ]);
  const payerShare = shares?.find((s) => s.member_user_id === payerId);
  const payeeShare = shares?.find((s) => s.member_user_id === payeeId);
  if (!payerShare || !payeeShare) redirect("/acerto?error=divisao-invalida");
  const paidByPayer = (payments ?? []).filter((p) => p.payer_user_id === payerId)
    .reduce((sum, p) => sum + Number(p.amount), 0);
  const remaining = Number(payerShare.planned_amount) - paidByPayer;
  if (amount > remaining + 0.005) redirect("/acerto?error=valor-excede");

  const { error } = await supabase.from("expense_payments").insert({
    couple_id: membership.couple_id, transaction_id: transactionId,
    payer_user_id: payerId, payee_user_id: payeeId,
    amount, confirmed_by: user.id,
  });
  if (error) redirect("/acerto?error=nao-salvou");
  redirect("/acerto?saved=1");
}

export async function undoSettlementPayment(formData: FormData) {
  const paymentId = String(formData.get("payment_id") ?? "");
  if (!paymentId) redirect("/acerto?error=nao-salvou");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: membership } = await supabase.from("couple_memberships").select("couple_id")
    .eq("user_id", user.id).maybeSingle();
  if (!membership) redirect("/casal");
  const { error } = await supabase.from("expense_payments").delete()
    .eq("id", paymentId).eq("couple_id", membership.couple_id);
  if (error) redirect("/acerto?error=nao-salvou");
  redirect("/acerto?undone=1");
}
