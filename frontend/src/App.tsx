import { Link, NavLink, Route, Routes } from "react-router-dom";
import type { ReactNode } from "react";
import HomePage from "./features/home/HomePage";
import RecipeDetailPage from "./features/recipes/RecipeDetailPage";
import RecipeEditorPage from "./features/recipes/RecipeEditorPage";
import RecipeImportPage from "./features/recipes/RecipeImportPage";
import RecipeListPage from "./features/recipes/RecipeListPage";
import RecipeTransferPage from "./features/recipes/RecipeTransferPage";
import MealPlanPage from "./features/planning/MealPlanPage";
import PantryPage from "./features/pantry/PantryPage";
import ShoppingListPage from "./features/shopping/ShoppingListPage";
import SessionGate from "./features/auth/SessionGate";
import VersionAttribution from "./VersionAttribution";

const sections = [
  { path: "/rezepte", label: "Rezepte", icon: "R" },
  { path: "/wochenplan", label: "Wochenplan", icon: "W" },
  { path: "/einkauf", label: "Einkauf", icon: "E" },
  { path: "/vorrat", label: "Vorrat", icon: "V" },
];

function App() {
  return (
    <SessionGate>
      {(accountControls, householdName) => (
        <MainApp
          accountControls={accountControls}
          householdName={householdName}
        />
      )}
    </SessionGate>
  );
}

function MainApp({
  accountControls,
  householdName,
}: {
  accountControls: ReactNode;
  householdName: string | null;
}) {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link className="brand" to="/" aria-label="Küchenzentrale Startseite">
          <span className="brand-mark" aria-hidden="true">
            K
          </span>
          <span className="brand-copy">
            <strong>Küchenzentrale</strong>
            <small>Rezepte, Wochenplan, Einkauf und Vorrat</small>
          </span>
        </Link>
        <nav className="primary-nav" aria-label="Hauptnavigation">
          {sections.map((section) => (
            <NavLink
              key={section.path}
              to={section.path}
              className={({ isActive }) =>
                isActive ? "nav-link active" : "nav-link"
              }
            >
              <span className="nav-icon" aria-hidden="true">
                {section.icon}
              </span>
              {section.label}
            </NavLink>
          ))}
        </nav>
        <p className="sidebar-note">Deine Küche. Deine Woche. Dein Plan.</p>
        <VersionAttribution />
      </aside>

      <main className="main-content">
        <header className="topbar">
          <p>DEIN ALLTAGSBEGLEITER</p>
          <div className="topbar-actions">
            <span className="status">
              <span aria-hidden="true" /> Alles an einem Ort
            </span>
            {accountControls}
          </div>
        </header>
        <Routes>
          <Route
            path="/"
            element={<HomePage householdName={householdName} />}
          />
          <Route path="/rezepte" element={<RecipeListPage />} />
          <Route path="/rezepte/archiv" element={<RecipeListPage archived />} />
          <Route path="/rezepte/neu" element={<RecipeEditorPage />} />
          <Route path="/rezepte/importieren" element={<RecipeImportPage />} />
          <Route
            path="/rezepte/json-importieren"
            element={<RecipeTransferPage />}
          />
          <Route path="/rezepte/:recipeId" element={<RecipeDetailPage />} />
          <Route
            path="/rezepte/:recipeId/bearbeiten"
            element={<RecipeEditorPage />}
          />
          <Route path="/wochenplan" element={<MealPlanPage />} />
          <Route path="/einkauf" element={<ShoppingListPage />} />
          <Route path="/vorrat" element={<PantryPage />} />
          <Route
            path="*"
            element={<ComingSoon title="Seite nicht gefunden" />}
          />
        </Routes>
      </main>
    </div>
  );
}

function ComingSoon({ title }: { title: string }) {
  return (
    <section className="coming-soon">
      <p className="eyebrow">SCHRITT FÜR SCHRITT</p>
      <h1>{title}</h1>
      <p>Hier entsteht der nächste Teil der Küchenzentrale.</p>
      <NavLink className="text-link" to="/">
        Zur Übersicht <span aria-hidden="true">→</span>
      </NavLink>
    </section>
  );
}

export default App;
