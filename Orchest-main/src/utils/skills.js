import skillsData from "../data/skills.json";

const rawPopular = Array.isArray(skillsData?.popular) ? skillsData.popular : [];
const rawAll = Array.isArray(skillsData?.all)
  ? skillsData.all
  : Array.isArray(skillsData)
    ? skillsData
    : [];

const normalizeSkill = (skill) => {
  if (typeof skill === "string") {
    return {
      name: skill,
      category: "",
      searchName: skill.toLowerCase(),
    };
  }

  const name = String(skill?.name || "").trim();
  return {
    name,
    category: String(skill?.category || "").trim(),
    searchName: name.toLowerCase(),
  };
};

const uniqueByName = (items) => {
  const map = new Map();
  items.forEach((item) => {
    if (!item?.name) return;
    if (!map.has(item.name)) map.set(item.name, item);
  });
  return Array.from(map.values());
};

export const allSkills = uniqueByName(rawAll.map(normalizeSkill));
export const popularSkills = uniqueByName(
  (rawPopular.length ? rawPopular : allSkills.slice(0, 18)).map(normalizeSkill)
);

export const allSkillNames = allSkills.map((skill) => skill.name);
