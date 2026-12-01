import { useMemo, useState } from "react";
import { popularSkills, allSkills } from "../utils/skills";

export default function SkillPicker({
  selectedSkills = [],
  onToggleSkill,
  title,
  headingTag = "h4",
  useGlass = true,
  sectionStyle,
  titleStyle,
}) {
  const [search, setSearch] = useState("");

  const normalizedSelected = useMemo(() => Array.from(new Set(selectedSkills.filter(Boolean))), [selectedSkills]);
  const query = search.trim().toLowerCase();

  const visibleSkills = useMemo(() => {
    if (!query) return popularSkills;
    return allSkills.filter((skill) => skill.searchName.includes(query));
  }, [query]);

  const HeadingTag = headingTag;
  const sectionClassName = useGlass ? "glass" : undefined;

  return (
    <section className={sectionClassName} style={sectionStyle}>
      <HeadingTag style={titleStyle}>{title}</HeadingTag>

      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search skills..."
          style={{ width: "100%" }}
        />

        {normalizedSelected.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
            {normalizedSelected.map((skill) => (
              <button
                key={skill}
                type="button"
                onClick={() => onToggleSkill(skill)}
                style={{
                  padding: "6px 14px",
                  borderRadius: "20px",
                  fontSize: "12px",
                  background: "var(--primary-muted)",
                  color: "var(--primary)",
                  border: "1px solid var(--primary)",
                  transition: "all 0.2s"
                }}
              >
                {skill} ×
              </button>
            ))}
          </div>
        )}

        <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
          {visibleSkills.map((skill) => {
            const isSelected = normalizedSelected.includes(skill.name);
            return (
              <button
                key={skill.name}
                type="button"
                onClick={() => onToggleSkill(skill.name)}
                style={{
                  padding: "6px 14px",
                  borderRadius: "20px",
                  fontSize: "12px",
                  background: isSelected ? "var(--primary-muted)" : "var(--bg-surface)",
                  color: isSelected ? "var(--primary)" : "var(--text-dim)",
                  border: `1px solid ${isSelected ? "var(--primary)" : "var(--border-main)"}`,
                  transition: "all 0.2s"
                }}
              >
                {skill.name}
              </button>
            );
          })}
        </div>

        {query && visibleSkills.length === 0 && (
          <p style={{ color: "var(--text-dim)", fontSize: "12px" }}>No skills found.</p>
        )}
      </div>
    </section>
  );
}
