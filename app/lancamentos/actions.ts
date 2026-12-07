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
  const amount = Number(String(formData.get("amount") ?? "").trim().replace(",", "."));
  const occurredOn = String(formData.get("occurred_on") ?? "");
  const status = salaryMode ? "paid" : String(formData.get("status") ?? "paid");
  const visibility = salaryMode || kind === "income" ? "private" : String(formData.get("visibility") ?? "private");
  const categoryId = String(formData.get("category_id") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim();
  const shareOne = Number(String(formData.get("share_one") ?? "0").replace(",", "."));
  const shareTwo = Number(String(formData.get("share_two") ?? "0").replace(",", "."));

  if (!["income", "expense"].includes(kind) || !description || description.length > 160 ||
      !Number.isFinite(amount) || amount <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(occurredOn) ||
      !["paid", "pending"].includes(status) || !["shared", "private"].includes(visibility) ||
      (kind === "expense" && visibility === "shared" &&
        (!Number.isFinite(shareOne) || !Number.isFinite(shareTwo) || shareOne < 0 || shareTwo < 0 ||
         Math.round((shareOne + shareTwo) * 100) !== Math.round(amount * 100)))) {
    redirect("/lancamentos?error=dados-invalidos");
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: membership, error: membershipError } = await supabase
    .from("couple_memberships").select("couple_id")
    .eq("user_id", user.id).maybeSingle();
  if (membershipError || !membership) redirect("/casal?error=espaco-nao-encontrado");

  const { data: members } = await supabase.from("couple_memberships")
    .select("user_id,joined_at").eq("couple_id", membership.couple_id)
    .order("joined_at", { ascending: true }).order("user_id", { ascending: true });

  if (kind === "expense" && visibility === "shared" && (!members || members.length !== 2)) {
    redirect("/lancamentos?error=casal-incompleto");
  }

  if (categoryId) {
    const { data: category } = await supabase.from("categories")
      .select("id,kind").eq("id", categoryId).eq("couple_id", membership.couple_id).eq("is_active",true).maybeSingle();
    if (!category || ![kind, "both"].includes(category.kind)) redirect("/lancamentos?error=categoria-invalida");
  }

  const { data: transaction, error } = await supabase.from("financial_transactions").insert({
    couple_id: membership.couple_id,
    owner_user_id: user.id,
    category_id: categoryId,
    kind, description, amount, occurred_on: occurredOn, status, visibility,
    notes: notes || (salaryMode ? "Renda individual" : null),
    paid_at: status === "paid" ? new Date().toISOString() : null,
  }).select("id").single();

  if (error || !transaction) redirect("/lancamentos?error=nao-foi-possivel-salvar");

  if (kind === "expense" && visibility === "shared" && members?.length === 2) {
    const { error: shareError } = await supabase.from("expense_shares").insert([
      { couple_id: membership.couple_id, transaction_id: transaction.id, member_user_id: members[0].user_id, planned_amount: shareOne, created_by: user.id },
      { couple_id: membership.couple_id, transaction_id: transaction.id, member_user_id: members[1].user_id, planned_amount: shareTwo, created_by: user.id },
    ]);
    if (shareError) {
      await supabase.from("financial_transactions").delete().eq("id", transaction.id).eq("owner_user_id", user.id);
      redirect("/lancamentos?error=nao-foi-possivel-salvar");
    }
  }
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

  const { data: transaction } = await supabase.from("financial_transactions")
    .select("id,recurring_expense_id").eq("id",id).eq("couple_id",membership.couple_id)
    .eq("kind","expense").eq("status","pending").maybeSingle();
  if (!transaction) redirect("/lancamentos?error=nao-foi-possivel-atualizar");

  if (transaction.recurring_expense_id) {
    const { error } = await supabase.rpc("mark_recurring_expense_paid", {
      p_recurring_expense_id: transaction.recurring_expense_id,
    });
    if (error) redirect("/lancamentos?error=nao-foi-possivel-atualizar");
  } else {
    const { error } = await supabase.from("financial_transactions")
      .update({ status: "paid", paid_at: new Date().toISOString() })
      .eq("id", id).eq("couple_id", membership.couple_id)
      .eq("kind", "expense").eq("status", "pending");
    if (error) redirect("/lancamentos?error=nao-foi-possivel-atualizar");
  }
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
  const {data:transaction}=await supabase.from("financial_transactions")
    .select("id,recurring_expense_id,recurring_income_id")
    .eq("id",id).eq("couple_id",membership.couple_id).maybeSingle();
  if(!transaction) redirect("/lancamentos?error=nao-encontrado");
  if(transaction.recurring_expense_id||transaction.recurring_income_id) redirect("/lancamentos?error=use-configuracoes-recorrentes");
  const { error } = await supabase.from("financial_transactions")
    .delete().eq("id", id).eq("couple_id", membership.couple_id);
  if (error) redirect("/lancamentos?error=nao-foi-possivel-excluir");
  redirect("/lancamentos?deleted=1");
}


export async function editTransaction(formData: FormData) {
  const id=String(formData.get("id")??"").trim();
  const description=String(formData.get("description")??"").trim();
  const amount=Number(String(formData.get("amount")??"").replace(",","."));
  const occurredOn=String(formData.get("occurred_on")??"");
  const categoryId=String(formData.get("category_id")??"").trim()||null;
  const status=String(formData.get("status")??"");
  const returnRaw=String(formData.get("return_to")??"");
  const returnTo=returnRaw.startsWith("/lancamentos")?returnRaw:"/lancamentos";
  if(!id||!description||description.length>160||!Number.isFinite(amount)||amount<=0||
     !/^\d{4}-\d{2}-\d{2}$/.test(occurredOn)||!["paid","pending"].includes(status)){
    redirect(`${returnTo}${returnTo.includes("?")?"&":"?"}error=dados-invalidos`);
  }
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) redirect("/login");
  const {data:membership}=await supabase.from("couple_memberships").select("couple_id").eq("user_id",user.id).maybeSingle();
  if(!membership) redirect("/casal");
  const {data:transaction}=await supabase.from("financial_transactions")
    .select("id,kind,visibility,owner_user_id,recurring_expense_id,recurring_income_id")
    .eq("id",id).eq("couple_id",membership.couple_id).eq("owner_user_id",user.id).maybeSingle();
  if(!transaction||transaction.recurring_expense_id||transaction.recurring_income_id){
    redirect(`${returnTo}${returnTo.includes("?")?"&":"?"}error=nao-foi-possivel-atualizar`);
  }
  let shareOne:number|null=null;
  let shareTwo:number|null=null;
  if(transaction.kind==="expense"&&transaction.visibility==="shared"){
    shareOne=Number(String(formData.get("share_one")??"").replace(",","."));
    shareTwo=Number(String(formData.get("share_two")??"").replace(",","."));
    if(!Number.isFinite(shareOne)||!Number.isFinite(shareTwo)||shareOne<0||shareTwo<0||
       Math.round((shareOne+shareTwo)*100)!==Math.round(amount*100)){
      redirect(`${returnTo}${returnTo.includes("?")?"&":"?"}error=divisao-invalida`);
    }
  }
  const {error}=await supabase.rpc("update_financial_transaction",{
    p_transaction_id:id,p_description:description,p_amount:amount,p_occurred_on:occurredOn,
    p_category_id:categoryId,p_status:status,p_share_one:shareOne,p_share_two:shareTwo
  });
  if(error) redirect(`${returnTo}${returnTo.includes("?")?"&":"?"}error=nao-foi-possivel-atualizar`);
  redirect(`${returnTo}${returnTo.includes("?")?"&":"?"}edited=1`);
}
