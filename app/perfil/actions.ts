"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const animals=["🐶","🐱","🐭","🐹","🐰","🦊","🐻","🐼","🐨","🐯","🦁","🐮","🐷","🐸","🐵","🐔","🐧","🐦","🐤","🦆","🦉","🐺","🐴","🦄","🐝","🦋","🐢","🐍","🐙","🐠","🐬","🐳","🦈","🐊","🦓","🐘","🦒","🦘","🐑","🦙","🦌","🦝","🦦","🦔","🦥","🦩","🦚","🦜","🦛","🦏","🐪","🦃","🦅","🦇","🦭","🦐","🦀","🦞","🦑","🦎","🐿️"];
const colors=["#FFD93D","#6CB4EE","#FF9FB2","#9AD29A","#A99BEA","#FFA45B","#D6EBFF"];

export async function updateMyProfile(formData:FormData) {
  const displayName=String(formData.get("display_name")??"").trim();
  const avatar=String(formData.get("avatar_emoji")??"🐤");
  const color=String(formData.get("background_color")??"#FFD93D");
  const password=String(formData.get("password")??"");
  if(!displayName||displayName.length>80||!animals.includes(avatar)||!colors.includes(color)||(password&&password.length<8)) redirect("/perfil?error=dados-invalidos");
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) redirect("/login");
  const {error}=await supabase.from("profiles").upsert({id:user.id,display_name:displayName,avatar_emoji:avatar,background_color:color},{onConflict:"id"});
  if(error) redirect("/perfil?error=nao-salvou");
  const {error:metaError}=await supabase.auth.updateUser({data:{display_name:displayName}});
  if(metaError) redirect("/perfil?error=nao-salvou");
  if(password) {
    const {error:passwordError}=await supabase.auth.updateUser({password});
    if(passwordError) redirect("/perfil?error=senha-nao-atualizada");
  }
  redirect("/perfil?saved=1");
}
