import { Toast } from "@heroui/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "./admin.css";
import { AdminPage } from "./admin_page";


createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Toast.Provider />
    <AdminPage />
  </StrictMode>,
);
