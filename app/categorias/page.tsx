import Link from "next/link";
import MobileNav from "@/app/components/mobile-nav";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { saveCategory, deleteCategory } from "./actions";

type Props = { searchParams: Promise<{error?:string;saved?:string;deleted?:string}> };
const colors = ["#FFD93D","#6CB4EE","#FF9FB2","#9AD29A","#A99BEA","#FFA45B","#C5A3FF","#D6EBFF"];
const emojis = ["🛒","🏠","🎬","🍕","🚗","💊","💅","🐾","🎁","💰","✨","💻","🛍️","📚","☕","🐶","💛","🎮"];

export default async function CategoriesPage({searchParams}:Props) {
  const params = await searchParams;
  const supabase = await createClient();
  const {data:{user}} = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const {data:membership} = await supabase.from("couple_memberships").select("couple_id").eq("user_id",user.id).maybeSingle();
  if (!membership) redirect("/casal");
  const {data:categories} = await supabase.from("categories").select("id,name,kind,icon,color,created_by")
    .eq("couple_id",membership.couple_id).eq("is_active",true).order("name");
  return <main className="transactions-page"><section className="transactions-wrap">
    <header className="transactions-topbar"><Link className="auth-brand" href="/">💛 nosso <b>dinheiro</b></Link><Link className="transactions-back" href="/">← Início</Link></header>
    <div className="transactions-heading"><div><div className="couple-kicker">PERSONALIZE SEU CANTINHO</div><h1>Categorias 💛</h1><p>Organize as opções de receitas e despesas do casal.</p></div></div>
    {params.error && <div className="auth-alert error">{params.error==="dados-invalidos"?"Confira nome, emoji, cor e tipo.":"Não foi possível concluir a alteração."}</div>}
    {params.saved && <div className="auth-alert success">Categoria salva.</div>}{params.deleted && <div className="auth-alert success">Categoria excluída. Os lançamentos antigos continuam preservados.</div>}
    <section className="launch-form-card"><h2>Nova categoria</h2><form action={saveCategory} className="auth-form category-form">
      <label>Nome<input name="name" maxLength={60} placeholder="Ex.: Academia" required/></label>
      <label>Emoji<select name="icon" defaultValue="💛">{emojis.map(e=><option key={e}>{e}</option>)}</select></label>
      <label>Cor<select name="color" defaultValue="#FFD93D">{colors.map(c=><option key={c} value={c}>{c}</option>)}</select></label>
      <label>Tipo<select name="kind" defaultValue="expense"><option value="expense">Despesa</option><option value="income">Receita</option><option value="both">Ambos</option></select></label>
      <button className="auth-submit" type="submit">Salvar categoria 💛</button>
    </form></section>
    <section className="launch-history-card"><h2>Minhas categorias</h2><div className="category-list">{(categories??[]).map(c=><article className="category-row" key={c.id}><span className="category-dot" style={{background:c.color}}>{c.icon}</span><div><strong>{c.name}</strong><small>{c.kind==="both"?"Receita e despesa":c.kind==="income"?"Receita":"Despesa"}</small></div><div className="category-actions">
      <details className="category-edit"><summary>Editar</summary><form action={saveCategory}><input type="hidden" name="id" value={c.id}/><input name="name" defaultValue={c.name} maxLength={60} required/><select name="kind" defaultValue={c.kind}><option value="expense">Despesa</option><option value="income">Receita</option><option value="both">Ambos</option></select><select name="icon" defaultValue={c.icon}>{emojis.map(e=><option key={e}>{e}</option>)}</select><select name="color" defaultValue={c.color}>{colors.map(color=><option key={color} value={color}>{color}</option>)}</select><button className="launch-action-button">Salvar</button></form></details>
      <form action={deleteCategory}><input type="hidden" name="id" value={c.id}/><button className="launch-action-button delete-launch">Excluir</button></form>
    </div></article>)}</div></section>
  </section><MobileNav active="categories"/>
  </main>;
}
