# Numéro de la dernière PR mergée, affiché dans le pied de page du site (README, « Numéro de version »).
# À charger avant docker compose, depuis la racine du projet : . ./version.sh
export VITE_APP_PR="$(git log --first-parent -n 20 --format=%s 2>/dev/null |
  sed -nE 's/^Merge pull request #([0-9]+) .*/\1/p; s/.*\(#([0-9]+)\)$/\1/p' | head -n 1)"
