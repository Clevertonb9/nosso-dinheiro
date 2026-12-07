import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import {updateMyProfile} from "./actions";
import AvatarPicker from "./avatar-picker";

type Props={searchParams:Promise<{error?:string;saved?:string}>};
const animals=[
 {emoji:"🐶",name:"Cachorro"},{emoji:"🐱",name:"Gato"},{emoji:"🐭",name:"Rato"},{emoji:"🐹",name:"Hamster"},{emoji:"🐰",name:"Coelho"},{emoji:"🦊",name:"Raposa"},{emoji:"🐻",name:"Urso"},{emoji:"🐼",name:"Panda"},{emoji:"🐨",name:"Coala"},{emoji:"🐯",name:"Tigre"},{emoji:"🦁",name:"Leão"},{emoji:"🐮",name:"Vaca"},{emoji:"🐷",name:"Porco"},{emoji:"🐸",name:"Sapo"},{emoji:"🐵",name:"Macaco"},{emoji:"🐔",name:"Galinha"},{emoji:"🐧",name:"Pinguim"},{emoji:"🐦",name:"Pássaro"},{emoji:"🐤",name:"Pintinho"},{emoji:"🦆",name:"Pato"},{emoji:"🦉",name:"Coruja"},{emoji:"🐺",name:"Lobo"},{emoji:"🐴",name:"Cavalo"},{emoji:"🦄",name:"Unicórnio"},{emoji:"🐝",name:"Abelha"},{emoji:"🦋",name:"Borboleta"},{emoji:"🐢",name:"Tartaruga"},{emoji:"🐍",name:"Cobra"},{emoji:"🐙",name:"Polvo"},{emoji:"🐠",name:"Peixe tropical"},{emoji:"🐬",name:"Golfinho"},{emoji:"🐳",name:"Baleia"},{emoji:"🦈",name:"Tubarão"},{emoji:"🐊",name:"Jacaré"},{emoji:"🦓",name:"Zebra"},{emoji:"🐘",name:"Elefante"},{emoji:"🦒",name:"Girafa"},{emoji:"🦘",name:"Canguru"},{emoji:"🐑",name:"Ovelha"},{emoji:"🦙",name:"Lhama"},{emoji:"🦌",name:"Veado"},{emoji:"🦝",name:"Guaxinim"},{emoji:"🦦",name:"Lontra"},{emoji:"🦔",name:"Ouriço"},{emoji:"🦥",name:"Bicho-preguiça"},{emoji:"🦩",name:"Flamingo"},{emoji:"🦚",name:"Pavão"},{emoji:"🦜",name:"Papagaio"},{emoji:"🦛",name:"Hipopótamo"},{emoji:"🦏",name:"Rinoceronte"},{emoji:"🐪",name:"Camelo"},{emoji:"🦃",name:"Peru"},{emoji:"🦅",name:"Águia"},{emoji:"🦇",name:"Morcego"},{emoji:"🦭",name:"Foca"},{emoji:"🦐",name:"Camarão"},{emoji:"🦀",name:"Caranguejo"},{emoji:"🦞",name:"Lagosta"},{emoji:"🦑",name:"Lula"},{emoji:"🦎",name:"Lagarto"},{emoji:"🐿️",name:"Esquilo"}
];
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
   <label>Escolha seu avatar</label><AvatarPicker animals={animals} initialAvatar={profile?.avatar_emoji??"🐤"} backgroundColor={profile?.background_color??"#FFD93D"}/>
   <label>Cor de fundo</label><div className="profile-color-grid">{colors.map(c=><label key={c}><input type="radio" name="background_color" value={c} defaultChecked={c===(profile?.background_color??"#FFD93D")}/><span style={{background:c}}/></label>)}</div>
   <label>Nova senha (opcional)<input name="password" type="password" minLength={8} autoComplete="new-password" placeholder="Deixe vazio para manter a atual"/></label>
   <button className="auth-submit" type="submit">Salvar meu perfil 💛</button>
  </form></section>
 </section></main>;
}
