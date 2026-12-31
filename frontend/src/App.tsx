import { NavLink, Route, Routes } from "react-router-dom";
import type { ReactNode } from "react";
import RecipeDetailPage from "./features/recipes/RecipeDetailPage";
import RecipeEditorPage from "./features/recipes/RecipeEditorPage";
import RecipeImportPage from "./features/recipes/RecipeImportPage";
import RecipeListPage from "./features/recipes/RecipeListPage";
import RecipeTransferPage from "./features/recipes/RecipeTransferPage";
import MealPlanPage from "./features/planning/MealPlanPage";
import PantryPage from "./features/pantry/PantryPage";
import ShoppingListPage from "./features/shopping/ShoppingListPage";
import SessionGate from "./features/auth/SessionGate";

const sections = [
  { path: "/rezepte", label: "Rezepte", icon: "R" },
  { path: "/wochenplan", label: "Wochenplan", icon: "W" },
  { path: "/einkauf", label: "Einkauf", icon: "E" },
  { path: "/vorrat", label: "Vorrat", icon: "V" },
];

function App() {
  return (
    <SessionGate>
      {(logoutButton) => <MainApp logoutButton={logoutButton} />}
    </SessionGate>
  );
}

function MainApp({ logoutButton }: { logoutButton: ReactNode }) {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="/" aria-label="Rezeptplaner Startseite">
          <span className="brand-mark" aria-hidden="true">
            R
          </span>
          <span>
            <strong>Rezeptplaner</strong>
            <small>Gutes Essen, gut geplant</small>
          </span>
        </a>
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
      </aside>

      <main className="main-content">
        <header className="topbar">
          <p>DEIN ALLTAGSBEGLEITER</p>
          <div className="topbar-actions">
            <span className="status">
              <span aria-hidden="true" /> Alles an einem Ort
            </span>
            {logoutButton}
          </div>
        </header>
        <Routes>
          <Route
            path="/"
            element={
              <section className="welcome">
                <p className="eyebrow">WILLKOMMEN IN DEINER KÜCHE</p>
                <h1>
                  Was kommt diese Woche
                  <br />
                  auf den Tisch?
                </h1>
                <p className="intro">
                  Sammle deine Lieblingsrezepte, plane entspannt voraus und
                  behalte den Einkauf ganz einfach im Blick.
                </p>
                <div className="welcome-actions">
                  <NavLink className="button button-primary" to="/wochenplan">
                    Woche planen <span aria-hidden="true">→</span>
                  </NavLink>
                  <NavLink className="button button-secondary" to="/rezepte">
                    Rezepte ansehen
                  </NavLink>
                </div>
                <div className="feature-grid">
                  <article className="feature-card">
                    <span
                      className="feature-icon recipe-icon"
                      aria-hidden="true"
                    >
                      01
                    </span>
                    <h2>Deine Rezepte</h2>
                    <p>Alles, was du gerne kochst, an einem Ort.</p>
                  </article>
                  <article className="feature-card">
                    <span className="feature-icon plan-icon" aria-hidden="true">
                      02
                    </span>
                    <h2>Deine Woche</h2>
                    <p>Mit wenigen Klicks entspannt vorausplanen.</p>
                  </article>
                  <NavLink className="feature-card-link" to="/einkauf">
                    <article className="feature-card">
                      <span
                        className="feature-icon shop-icon"
                        aria-hidden="true"
                      >
                        03
                      </span>
                      <h2>Dein Einkauf</h2>
                      <p>Alles Nötige gesammelt auf einer Liste.</p>
                    </article>
                  </NavLink>
                  <NavLink className="feature-card-link" to="/vorrat">
                    <article className="feature-card">
                      <span
                        className="feature-icon pantry-icon"
                        aria-hidden="true"
                      >
                        04
                      </span>
                      <h2>Dein Vorrat</h2>
                      <p>Immer-da-Zutaten und was fast leer ist.</p>
                    </article>
                  </NavLink>
                </div>
              </section>
            }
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
      <p>Hier entsteht der nächste Teil deines Rezeptplaners.</p>
      <NavLink className="text-link" to="/">
        Zur Übersicht <span aria-hidden="true">→</span>
      </NavLink>
    </section>
  );
}

export default App;
