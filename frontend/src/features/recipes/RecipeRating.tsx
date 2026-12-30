import { useState } from "react";

interface RecipeRatingProps {
  rating: number | null;
  onChange: (rating: number | null) => Promise<void>;
}

function RecipeRating({ rating, onChange }: RecipeRatingProps) {
  const [saving, setSaving] = useState(false);

  async function save(value: number | null) {
    setSaving(true);
    try {
      await onChange(value);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="recipe-rating"
      role="group"
      aria-label={
        rating === null
          ? "Rezept nicht bewertet"
          : `Bewertung: ${rating} von 5 Sternen`
      }
    >
      {Array.from({ length: 5 }, (_, index) => {
        const value = index + 1;
        return (
          <button
            key={value}
            className={value <= (rating ?? 0) ? "recipe-rating-filled" : ""}
            type="button"
            aria-label={`${value} ${value === 1 ? "Stern" : "Sterne"} bewerten`}
            aria-pressed={rating === value}
            disabled={saving}
            onClick={() => void save(value)}
          >
            {value <= (rating ?? 0) ? "★" : "☆"}
          </button>
        );
      })}
      {rating !== null && (
        <button
          className="recipe-rating-clear"
          type="button"
          aria-label="Bewertung entfernen"
          disabled={saving}
          onClick={() => void save(null)}
        >
          Entfernen
        </button>
      )}
    </div>
  );
}

export default RecipeRating;
