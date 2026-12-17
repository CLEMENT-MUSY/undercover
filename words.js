const WORD_PACKS = {
  nourriture: {
    label: "Nourriture & Boissons",
    pairs: [
      ["Pizza", "Tarte flambée"],
      ["Croissant", "Pain au chocolat"],
      ["Café", "Thé"],
      ["Coca-Cola", "Pepsi"],
      ["Burger", "Sandwich"],
      ["Frites", "Potatoes"],
      ["Sushi", "Maki"],
      ["Chocolat", "Nutella"],
      ["Pomme", "Poire"],
      ["Fraise", "Framboise"],
      ["Fromage", "Beurre"],
      ["Pâtes", "Riz"],
      ["Glace", "Sorbet"],
      ["Crêpe", "Gaufre"],
      ["Bière", "Cidre"],
      ["Vin rouge", "Vin rosé"],
      ["Eau plate", "Eau gazeuse"],
      ["Ketchup", "Mayonnaise"],
      ["Baguette", "Pain de mie"],
      ["Raclette", "Fondue"]
    ]
  },
  animaux: {
    label: "Animaux",
    pairs: [
      ["Chien", "Loup"],
      ["Chat", "Tigre"],
      ["Lion", "Guépard"],
      ["Cheval", "Âne"],
      ["Vache", "Taureau"],
      ["Mouton", "Chèvre"],
      ["Poule", "Canard"],
      ["Aigle", "Faucon"],
      ["Dauphin", "Requin"],
      ["Baleine", "Orque"],
      ["Abeille", "Guêpe"],
      ["Papillon", "Libellule"],
      ["Serpent", "Lézard"],
      ["Grenouille", "Crapaud"],
      ["Ours", "Panda"],
      ["Singe", "Gorille"],
      ["Lapin", "Lièvre"],
      ["Souris", "Rat"],
      ["Tortue", "Escargot"],
      ["Pingouin", "Manchot"]
    ]
  },
  quotidien: {
    label: "Objets du quotidien",
    pairs: [
      ["Téléphone", "Tablette"],
      ["Ordinateur", "Télévision"],
      ["Chaise", "Fauteuil"],
      ["Canapé", "Lit"],
      ["Stylo", "Crayon"],
      ["Cahier", "Livre"],
      ["Lunettes", "Lentilles"],
      ["Montre", "Bracelet"],
      ["Clé", "Badge"],
      ["Sac à dos", "Valise"],
      ["Parapluie", "Imperméable"],
      ["Fourchette", "Cuillère"],
      ["Verre", "Tasse"],
      ["Miroir", "Fenêtre"],
      ["Lampe", "Bougie"],
      ["Brosse à dents", "Dentifrice"],
      ["Savon", "Shampoing"],
      ["Oreiller", "Couette"],
      ["Ciseaux", "Couteau"],
      ["Casque", "Écouteurs"]
    ]
  },
  lieux: {
    label: "Lieux & Voyages",
    pairs: [
      ["Plage", "Piscine"],
      ["Montagne", "Forêt"],
      ["Cinéma", "Théâtre"],
      ["Restaurant", "Café"],
      ["École", "Université"],
      ["Hôpital", "Pharmacie"],
      ["Supermarché", "Épicerie"],
      ["Aéroport", "Gare"],
      ["Hôtel", "Camping"],
      ["Musée", "Bibliothèque"],
      ["Stade", "Salle de sport"],
      ["Parc", "Jardin"],
      ["Boulangerie", "Pâtisserie"],
      ["Banque", "Poste"],
      ["Discothèque", "Bar"],
      ["Zoo", "Aquarium"],
      ["Désert", "Savane"],
      ["Île", "Presqu'île"],
      ["Château", "Palais"],
      ["Métro", "Tramway"]
    ]
  },
  metiers: {
    label: "Métiers",
    pairs: [
      ["Médecin", "Infirmier"],
      ["Pompier", "Policier"],
      ["Professeur", "Éducateur"],
      ["Boulanger", "Pâtissier"],
      ["Cuisinier", "Serveur"],
      ["Pilote", "Steward"],
      ["Avocat", "Juge"],
      ["Architecte", "Maçon"],
      ["Journaliste", "Écrivain"],
      ["Acteur", "Chanteur"],
      ["Photographe", "Caméraman"],
      ["Coiffeur", "Esthéticienne"],
      ["Dentiste", "Pharmacien"],
      ["Vétérinaire", "Agriculteur"],
      ["Développeur", "Designer"],
      ["Mécanicien", "Électricien"],
      ["Facteur", "Livreur"],
      ["Astronaute", "Scientifique"],
      ["Magicien", "Clown"],
      ["Détective", "Espion"]
    ]
  },
  loisirs: {
    label: "Sports & Loisirs",
    pairs: [
      ["Football", "Rugby"],
      ["Tennis", "Badminton"],
      ["Basketball", "Handball"],
      ["Natation", "Plongée"],
      ["Ski", "Snowboard"],
      ["Vélo", "Trottinette"],
      ["Course à pied", "Marche"],
      ["Boxe", "Judo"],
      ["Guitare", "Piano"],
      ["Batterie", "Violon"],
      ["Jeu vidéo", "Jeu de société"],
      ["Échecs", "Dames"],
      ["Poker", "Uno"],
      ["Peinture", "Dessin"],
      ["Danse", "Gymnastique"],
      ["Escalade", "Randonnée"],
      ["Surf", "Skateboard"],
      ["Golf", "Bowling"],
      ["Pêche", "Chasse"],
      ["Yoga", "Méditation"]
    ]
  },
  soiree: {
    label: "Soirée",
    pairs: [
      ["Lunette", "Télescope"],
      ["Permis", "Sans permis"],
      ["Mère Noël", "Père Noël"],
      ["Raie du cul", "Cul de raie"],
      ["Civil", "Undercover"],
      ["Canard", "Canne"],
      ["3", "4"],
      ["Soirée", "Fête"]
    ]
  }
};

function getRandomWordPair(selectedThemes = [], customPairs = [], customOnly = false) {
  let pool = [];

  if (customOnly && customPairs && customPairs.length > 0) {
    pool = [...customPairs];
  } else {
    if (customPairs && customPairs.length > 0) {
      pool = pool.concat(customPairs);
    }

    const themesToUse =
      selectedThemes && selectedThemes.length > 0
        ? selectedThemes.filter((t) => WORD_PACKS[t])
        : Object.keys(WORD_PACKS);

    for (const theme of themesToUse) {
      pool = pool.concat(WORD_PACKS[theme].pairs);
    }
  }

  if (pool.length === 0) {
    pool = WORD_PACKS.nourriture.pairs;
  }

  const pair = pool[Math.floor(Math.random() * pool.length)];
  // Randomly decide which word is Civil and which is Undercover
  if (Math.random() < 0.5) {
    return { civilWord: pair[0], undercoverWord: pair[1] };
  }
  return { civilWord: pair[1], undercoverWord: pair[0] };
}

module.exports = { WORD_PACKS, getRandomWordPair };
