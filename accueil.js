// Accueil GitHub Pages : intégré dans un widget Grist (iframe), la racine
// devient le widget principal (application v3). Ouverte directement, elle
// reste la page d'accueil.
if (window.self !== window.top) {
  location.replace("v3/app/");
}
