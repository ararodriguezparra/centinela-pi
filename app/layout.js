import "@fontsource-variable/geist";
import "./globals.css";
export const metadata = {
  title: "Centinela PI · Vigilancia de marcas",
  description: "Panel de vigilancia de marcas en marketplaces de México.",
};
export default function Layout({ children }) {
  return (
    <html lang="es-MX">
      <body>{children}</body>
    </html>
  );
}
