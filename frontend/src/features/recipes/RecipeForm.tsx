import { zodResolver } from "@hookform/resolvers/zod";
import { useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import type { RecipeInput } from "../../types/recipe";
import { emptyRecipeValues } from "./recipeFormData";

const ingredientSchema = z
  .object({
    name: z.string().trim().max(200),
    amount: z
      .string()
      .trim()
      .refine(
        (value) => !value || /^\d+(?:[.,]\d{1,3})?$/.test(value),
        "Gib eine Zahl mit höchstens drei Nachkommastellen ein.",
      ),
    amount_text: z.string().trim().max(100),
    unit: z.string().trim().max(40),
    note: z.string().trim().max(300),
  })
  .refine((ingredient) => !(ingredient.amount && ingredient.amount_text), {
    message: "Nutze entweder eine Zahl oder einen Mengenhinweis.",
    path: ["amount_text"],
  })
  .refine(
    (ingredient) =>
      !ingredient.amount || Number(ingredient.amount.replace(",", ".")) > 0,
    { message: "Die Menge muss größer als null sein.", path: ["amount"] },
  );

function ingredientHasContent(
  ingredient: z.infer<typeof ingredientSchema>,
): boolean {
  return Object.values(ingredient).some((value) => value.trim());
}

const minutesSchema = z
  .string()
  .refine(
    (value) => !value || /^\d+$/.test(value),
    "Bitte gib ganze Minuten ein.",
  )
  .refine((value) => !value || Number(value) <= 1440, "Maximal 1440 Minuten.");

const recipeFormSchema = z.object({
  title: z.string().trim().min(1, "Bitte gib einen Rezeptnamen ein.").max(200),
  description: z.string().max(10000),
  source_url: z
    .string()
    .refine(
      (value) => !value || /^https?:\/\/\S+$/i.test(value),
      "Gib eine gültige http- oder https-URL ein.",
    ),
  base_servings: z.number().int().min(1, "Mindestens eine Portion.").max(100),
  preparation_minutes: minutesSchema,
  cooking_minutes: minutesSchema,
  ingredients: z.array(ingredientSchema).superRefine((ingredients, context) => {
    const hasIngredient = ingredients.some((ingredient) =>
      ingredient.name.trim(),
    );
    if (!hasIngredient) {
      context.addIssue({
        code: "custom",
        message: "Bitte gib eine Zutat ein.",
        path: [0, "name"],
      });
    }
    ingredients.forEach((ingredient, index) => {
      if (ingredientHasContent(ingredient) && !ingredient.name.trim()) {
        context.addIssue({
          code: "custom",
          message: "Bitte gib eine Zutat ein.",
          path: [index, "name"],
        });
      }
    });
  }),
  steps: z
    .array(
      z.object({
        instruction: z
          .string()
          .trim()
          .min(1, "Bitte beschreibe den Schritt.")
          .max(5000),
      }),
    )
    .min(1, "Füge mindestens einen Zubereitungsschritt hinzu."),
  categories: z.string().max(500),
  tags: z.string().max(500),
});

export type RecipeFormValues = z.infer<typeof recipeFormSchema>;

function splitNames(value: string): string[] {
  return value
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);
}

function optionalNumber(value: string): number | null {
  return value.trim() ? Number(value) : null;
}

interface RecipeFormProps {
  initialValues?: RecipeFormValues;
  submitLabel: string;
  onSubmit: (data: RecipeInput) => Promise<void>;
}

function RecipeForm({
  initialValues = emptyRecipeValues,
  submitLabel,
  onSubmit,
}: RecipeFormProps) {
  const {
    register,
    control,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<RecipeFormValues>({
    resolver: zodResolver(recipeFormSchema),
    defaultValues: initialValues,
  });
  const ingredients = useFieldArray({ control, name: "ingredients" });
  const steps = useFieldArray({ control, name: "steps" });

  function appendIngredient() {
    ingredients.append(
      {
        name: "",
        amount: "",
        amount_text: "",
        unit: "",
        note: "",
      },
      { shouldFocus: false },
    );
  }

  async function submit(values: RecipeFormValues) {
    await onSubmit({
      title: values.title.trim(),
      description: values.description.trim() || null,
      source_url: values.source_url.trim() || null,
      base_servings: values.base_servings,
      preparation_minutes: optionalNumber(values.preparation_minutes),
      cooking_minutes: optionalNumber(values.cooking_minutes),
      ingredients: values.ingredients
        .filter(ingredientHasContent)
        .map((ingredient) => ({
          name: ingredient.name.trim(),
          amount: ingredient.amount.trim()
            ? ingredient.amount.trim().replace(",", ".")
            : null,
          amount_text: ingredient.amount_text.trim() || null,
          unit: ingredient.unit.trim() || null,
          note: ingredient.note.trim() || null,
        })),
      steps: values.steps.map((step) => step.instruction.trim()),
      categories: splitNames(values.categories),
      tags: splitNames(values.tags),
    });
  }

  return (
    <form className="recipe-form" noValidate onSubmit={handleSubmit(submit)}>
      <section className="form-section">
        <h2>Grundlagen</h2>
        <div className="form-grid">
          <label className="form-field form-field-wide">
            Rezeptname <span aria-hidden="true">*</span>
            <input autoComplete="off" {...register("title")} />
            {errors.title && (
              <small className="field-error">{errors.title.message}</small>
            )}
          </label>
          <label className="form-field">
            Portionen <span aria-hidden="true">*</span>
            <input
              type="number"
              min="1"
              max="100"
              {...register("base_servings", { valueAsNumber: true })}
            />
            {errors.base_servings && (
              <small className="field-error">
                {errors.base_servings.message}
              </small>
            )}
          </label>
          <label className="form-field">
            Vorbereitung (Minuten)
            <input inputMode="numeric" {...register("preparation_minutes")} />
            {errors.preparation_minutes && (
              <small className="field-error">
                {errors.preparation_minutes.message}
              </small>
            )}
          </label>
          <label className="form-field">
            Kochzeit (Minuten)
            <input inputMode="numeric" {...register("cooking_minutes")} />
            {errors.cooking_minutes && (
              <small className="field-error">
                {errors.cooking_minutes.message}
              </small>
            )}
          </label>
          <label className="form-field form-field-wide">
            Beschreibung
            <textarea rows={3} {...register("description")} />
            {errors.description && (
              <small className="field-error">
                {errors.description.message}
              </small>
            )}
          </label>
          <label className="form-field form-field-wide">
            Quelle oder URL
            <input
              type="url"
              placeholder="https://"
              {...register("source_url")}
            />
            {errors.source_url && (
              <small className="field-error">{errors.source_url.message}</small>
            )}
          </label>
        </div>
      </section>

      <section className="form-section">
        <div className="form-section-heading">
          <div>
            <h2>Zutaten</h2>
            <p>
              Mengen dürfen auch als Text angegeben werden, zum Beispiel „nach
              Geschmack“.
            </p>
          </div>
          <button
            className="button button-secondary"
            type="button"
            onClick={appendIngredient}
          >
            + Zutat hinzufügen
          </button>
        </div>
        {errors.ingredients?.root && (
          <small className="field-error">
            {errors.ingredients.root.message}
          </small>
        )}
        {ingredients.fields.map((field, index) => {
          const nameField = register(`ingredients.${index}.name`);

          return (
            <div className="repeatable-row ingredient-row" key={field.id}>
              <label className="form-field">
                Zutat <span aria-hidden="true">*</span>
                <input
                  {...nameField}
                  onChange={(event) => {
                    const wasEmpty = !getValues(
                      `ingredients.${index}.name`,
                    ).trim();
                    nameField.onChange(event);
                    if (
                      wasEmpty &&
                      index === ingredients.fields.length - 1 &&
                      event.target.value.trim()
                    ) {
                      appendIngredient();
                    }
                  }}
                />
                {errors.ingredients?.[index]?.name && (
                  <small className="field-error">
                    {errors.ingredients[index]?.name?.message}
                  </small>
                )}
              </label>
              <label className="form-field">
                Menge
                <input
                  inputMode="decimal"
                  placeholder="z. B. 250"
                  {...register(`ingredients.${index}.amount`)}
                />
                {errors.ingredients?.[index]?.amount && (
                  <small className="field-error">
                    {errors.ingredients[index]?.amount?.message}
                  </small>
                )}
              </label>
              <label className="form-field">
                Einheit
                <input
                  placeholder="g, ml, Stück"
                  {...register(`ingredients.${index}.unit`)}
                />
              </label>
              <label className="form-field">
                Mengenhinweis
                <input
                  placeholder="oder z. B. eine Prise"
                  {...register(`ingredients.${index}.amount_text`)}
                />
                {errors.ingredients?.[index]?.amount_text && (
                  <small className="field-error">
                    {errors.ingredients[index]?.amount_text?.message}
                  </small>
                )}
              </label>
              <label className="form-field form-field-wide">
                Notiz
                <input
                  placeholder="Optional"
                  {...register(`ingredients.${index}.note`)}
                />
              </label>
              <button
                className="remove-row"
                type="button"
                aria-label={`Zutat ${index + 1} entfernen`}
                onClick={() => ingredients.remove(index)}
              >
                Entfernen
              </button>
            </div>
          );
        })}
      </section>

      <section className="form-section">
        <div className="form-section-heading">
          <div>
            <h2>Zubereitung</h2>
            <p>Die Reihenfolge der Schritte bleibt erhalten.</p>
          </div>
          <button
            className="button button-secondary"
            type="button"
            onClick={() => steps.append({ instruction: "" })}
          >
            + Schritt hinzufügen
          </button>
        </div>
        {errors.steps?.root && (
          <small className="field-error">{errors.steps.root.message}</small>
        )}
        {steps.fields.map((field, index) => (
          <div className="step-field" key={field.id}>
            <label className="form-field" htmlFor={`recipe-step-${index}`}>
              Schritt {index + 1} <span aria-hidden="true">*</span>
            </label>
            <div className="step-input-row">
              <textarea
                id={`recipe-step-${index}`}
                rows={2}
                {...register(`steps.${index}.instruction`)}
              />
              <button
                className="remove-row"
                type="button"
                aria-label={`Schritt ${index + 1} entfernen`}
                onClick={() => steps.remove(index)}
              >
                Entfernen
              </button>
            </div>
            {errors.steps?.[index]?.instruction && (
              <small className="field-error">
                {errors.steps[index]?.instruction?.message}
              </small>
            )}
          </div>
        ))}
      </section>

      <section className="form-section">
        <h2>Kategorien und Tags</h2>
        <div className="form-grid">
          <label className="form-field">
            Kategorien
            <input
              placeholder="z. B. Abendessen, Suppe"
              {...register("categories")}
            />
            <small>Mehrere Einträge durch Kommas trennen.</small>
          </label>
          <label className="form-field">
            Tags
            <input
              placeholder="z. B. vegetarisch, schnell"
              {...register("tags")}
            />
            <small>Mehrere Einträge durch Kommas trennen.</small>
          </label>
        </div>
      </section>

      <div className="form-actions">
        <button
          className="button button-primary"
          type="submit"
          disabled={isSubmitting}
        >
          {isSubmitting ? "Wird gespeichert …" : submitLabel}
        </button>
      </div>
    </form>
  );
}

export default RecipeForm;
