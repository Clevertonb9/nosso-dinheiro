"use client";

import { useMemo, useState } from "react";

type Animal = { emoji: string; name: string };

type Props = {
  animals: Animal[];
  initialAvatar: string;
  backgroundColor: string;
  colors: string[];
};

export default function AvatarPicker({ animals, initialAvatar, backgroundColor, colors }: Props) {
  const [selected, setSelected] = useState(initialAvatar);
  const [selectedColor, setSelectedColor] = useState(backgroundColor);
  const [search, setSearch] = useState("");
  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("pt-BR");
    if (!term) return animals;
    return animals.filter((animal) =>
      animal.name.toLocaleLowerCase("pt-BR").includes(term) || animal.emoji.includes(term)
    );
  }, [animals, search]);

  return (
    <div className="avatar-picker">
      <div className="profile-avatar-preview" style={{ background: selectedColor }}>{selected}</div>
      <label htmlFor="animal-search">Buscar animal</label>
      <input
        id="animal-search"
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Digite: gato, cachorro, panda..."
      />
      <div className="profile-animal-grid">
        {filtered.map((animal) => (
          <label key={animal.emoji} title={animal.name}>
            <input
              type="radio"
              name="avatar_emoji"
              value={animal.emoji}
              checked={selected === animal.emoji}
              onChange={() => setSelected(animal.emoji)}
            />
            <span aria-label={animal.name}>{animal.emoji}</span>
          </label>
        ))}
      </div>
      {filtered.length === 0 && <p className="empty-transactions">Nenhum animal encontrado. Tente outro nome. 🐾</p>}
      <label>Cor de fundo</label>
      <div className="profile-color-grid">{colors.map((color) => <label key={color} title={color}><input type="radio" name="background_color" value={color} checked={selectedColor===color} onChange={()=>setSelectedColor(color)}/><span style={{background:color}}/></label>)}</div>
    </div>
  );
}
