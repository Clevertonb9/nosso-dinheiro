import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import {updateMyProfile} from "./actions";

type Props={searchParams:Promise<{error?:string;saved?:string}>};
const animals=["🐶","🐱","🐭","🐹","🐰","🦊","🐻","🐼","🐨","🐯","🦁","🐮","🐷","🐸","🐵","🐔","🐧","🐦","🐤","🦆","🦉","🐺","🐴","🦄","🐝","🦋","🐢","🐍","🐙","🐠","🐬","🐳","🦈","🐊","🦓","🐘","🦒","🦘","🐑","🦙","🦌","🦝","🦦","🦔"];
const colors=["#FFD93D","#6CB4EE","#FF9FB2","#9AD29A","#A99BEA","#FFA45B","#D6EBFF"];

export default async function ProfilePage({searchParams}:Props){
 const params=await searchParams;
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user) redirect("/login");
 const {data:profile}=await supabase.from("profiles").select("display_name,avatar_emoji,background_color").eq("id",user.id).maybeSingle();
 return <main className="transactions-page"><section className="transactions-wrap">
  <header className="transactions-topbar"><a className="auth-brand" href="/">💛 nosso <b>dinheiro</b></a><a className="transactions-back" href="/">← Início</a></header>
  <div className="transactions-heading"><div><div className="couple-kicker">SUA CONTA</div><h1>Meu perfil 🐤</h1><p>Personalize seu cantinho.</p></div></div>
  {params.error&&<div className="auth-alert error">{params.error==="dados-invalidos"?"Confira os campos. A senha deve ter pelo menos 8 caracteres.":"Não foi possível salvar todas as alterações."}</div>}
  {params.saved&&<div className="auth-alert success">Seu perfil foi atualizado. 💛</div>}
  <section className="launch-form-card"><form action={updateMyProfile} className="auth-form profile-form">
   <label>Nome<input name="display_name" maxLength={80} defaultValue={profile?.display_name??String(user.user_metadata?.display_name??"")} required/></label>
   <div className="profile-avatar-preview" style={{background:profile?.background_color??"#FFD93D"}}>{profile?.avatar_emoji??"🐤"}</div>
   <label>Escolha seu avatar</label><div className="profile-animal-grid">{animals.map(a=><label key={a}><input type="radio" name="avatar_emoji" value={a} defaultChecked={a===(profile?.avatar_emoji??"🐤")}/><span>{a}</span></label>)}</div>
   <label>Cor de fundo</label><div className="profile-color-grid">{colors.map(c=><label key={c}><input type="radio" name="background_color" value={c} defaultChecked={c===(profile?.background_color??"#FFD93D")}/><span style={{background:c}}/></label>)}</div>
   <label>Nova senha (opcional)<input name="password" type="password" minLength={8} autoComplete="new-password" placeholder="Deixe vazio para manter a atual"/></label>
   <button className="auth-submit" type="submit">Salvar meu perfil 💛</button>
  </form></section>
 </section></main>;
}
