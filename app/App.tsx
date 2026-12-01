import * as React from "react";
import { MainMenuLocation, MainMenuPage } from "../shared/ui/shell/MainMenuPage";
import { UserMaintenancePage } from "../modules/user/ui/react/UserMaintenancePage";
import { EmployeListPage } from "../modules/employe/ui/react/EmployeListPage";
import { LoginPage } from "../modules/auth/ui/react/LoginPage";
import { AuthSession } from "../modules/auth/infrastructure/AuthHttpGateway";
import { InformesPage } from "../modules/informes/ui/react/InformesPage";

import { ContinenteMaintenancePage } from "../modules/continente/ui/react/ContinenteMaintenancePage";
import { PaisMaintenancePage } from "../modules/pais/ui/react/PaisMaintenancePage";
import { RegionMaintenancePage } from "../modules/region/ui/react/RegionMaintenancePage";
import { CiudadMaintenancePage } from "../modules/ciudad/ui/react/CiudadMaintenancePage";
import { ComunaMaintenancePage } from "../modules/comuna/ui/react/ComunaMaintenancePage";
import { ProvinciaMaintenancePage } from "../modules/provincia/ui/react/ProvinciaMaintenancePage";
import { LocalidadMaintenancePage } from "../modules/localidad/ui/react/LocalidadMaintenancePage";
import { ProveedorMaintenancePage } from "../modules/proveedor/ui/react/ProveedorMaintenancePage";
import { TablaMaestraMaintenancePage } from "../modules/tabla-maestra/ui/react/TablaMaestraMaintenancePage";
import { ItemMaintenancePage } from "../modules/item/ui/react/ItemMaintenancePage";

type Screen = "menu" | "users" | "employees" | "informes" | "suppliers" | "continentes" | "paises" | "regiones" | "ciudades" | "comunas" | "provincias" | "localidades" | "tabla" | "items";

// Composition root del shell POS. El formulario inicial sólo entrega la
// opción confirmada (regla 1A.2); este componente decide qué pantalla
// mostrar. Usuarios y Empleados cuelgan de 00 Administración del Sistema;
// Estado de sincronización queda pendiente de su propia ventana; Cierre de
// sesión vuelve al login. Las opciones se identifican por `action`, no por
// código, para que renumerar el menú no rompa el ruteo.
//
// La sesión (AuthSignIn) sólo bloquea esta pantalla: mientras no hay
// `session`, lo único que se puede ver es LoginPage. No hay token exigido
// en /users, /employe, etc. todavía -- decisión explícita para no tocar
// todos los routers existentes en esta primera etapa.
export function App() {
  const [session, setSession] = React.useState<AuthSession | null>(null);
  const [screen, setScreen] = React.useState<Screen>("menu");
  // Tabla abierta en el mantenedor genérico (screen === "tabla").
  const [tabla, setTabla] = React.useState("");
  // Dónde estaba el menú al abrir una pantalla: Esc vuelve ahí y no a la raíz.
  const [menuLocation, setMenuLocation] = React.useState<MainMenuLocation | undefined>(undefined);

  if (!session) {
    return <LoginPage onSuccess={setSession} />;
  }

  if (screen === "users") {
    return <UserMaintenancePage onBack={() => setScreen("menu")} />;
  }

  if (screen === "employees") {
    return <EmployeListPage onBack={() => setScreen("menu")} />;
  }

  if (screen === "informes") {
    return <InformesPage onBack={() => setScreen("menu")} />;
  }

  if (screen === "suppliers") {
    return <ProveedorMaintenancePage onBack={() => setScreen("menu")} userId={session.id} />;
  }

  if (screen === "continentes") {
    return <ContinenteMaintenancePage onBack={() => setScreen("menu")} />;
  }

  if (screen === "paises") {
    return <PaisMaintenancePage onBack={() => setScreen("menu")} />;
  }

  if (screen === "regiones") {
    return <RegionMaintenancePage onBack={() => setScreen("menu")} />;
  }

  if (screen === "provincias") {
    return <ProvinciaMaintenancePage onBack={() => setScreen("menu")} />;
  }

  if (screen === "localidades") {
    return <LocalidadMaintenancePage onBack={() => setScreen("menu")} />;
  }

  if (screen === "comunas") {
    return <ComunaMaintenancePage onBack={() => setScreen("menu")} />;
  }

  if (screen === "ciudades") {
    return <CiudadMaintenancePage onBack={() => setScreen("menu")} />;
  }

  if (screen === "items") {
    return <ItemMaintenancePage onBack={() => setScreen("menu")} usuario={session.username} />;
  }

  if (screen === "tabla") {
    return <TablaMaestraMaintenancePage key={tabla} tipo={tabla} onBack={() => setScreen("menu")} />;
  }

  return (
    <MainMenuPage
      user={session.username}
      initialLocation={menuLocation}
      onOptionConfirmed={(option, location) => {
        setMenuLocation(location);
        if (option.action === "users") {
          setScreen("users");
        } else if (option.action === "employees") {
          setScreen("employees");
        } else if (option.action === "suppliers") {
          setScreen("suppliers");
        } else if (option.action === "item-producto") {
          setScreen("items");
        } else if (option.tabla) {
          setTabla(option.tabla);
          setScreen("tabla");
        } else if (option.action === "dir-continente") {
          setScreen("continentes");
        } else if (option.action === "dir-pais") {
          setScreen("paises");
        } else if (option.action === "dir-region") {
          setScreen("regiones");
        } else if (option.action === "dir-ciudad") {
          setScreen("ciudades");
        } else if (option.action === "dir-comuna") {
          setScreen("comunas");
        } else if (option.action === "dir-provincia") {
          setScreen("provincias");
        } else if (option.action === "dir-localidad") {
          setScreen("localidades");
        } else if (option.action === "signout") {
          setSession(null);
          setMenuLocation(undefined);
        } else if (option.action === "informes") {
          setScreen("informes");
        }
      }}
    />
  );
}
