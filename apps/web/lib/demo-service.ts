import { Project } from "../data/demo";
export interface ChatMessage {
  id: string;
  role: "assistant" | "user";
  text: string;
}
export interface CopilotService {
  reply(question: string, project: Project): Promise<string>;
}
export const demoCopilot: CopilotService = {
  async reply(question, project) {
    await new Promise((resolve) => setTimeout(resolve, 650));
    const q = question.toLowerCase();
    if (/budget|document|dossier|manqu/.test(q))
      return "Dans cette démonstration, il manque le budget détaillé et la note d’intention. Ouvrez « Préparer ma candidature » pour compléter la checklist. Aucun document privé n’est transmis.";
    if (/festival|premi|diffus/.test(q))
      return (
        "Pour « " +
        project.title +
        " », la sélection de démonstration comprend les JCC, FIDMarseille et Visions du Réel. Vérifiez les règlements et les conditions de première avant de soumettre : ces informations ne sont pas vérifiées."
      );
    if (/lieu|tournage|scène|scene/.test(q))
      return "Explorez Tunis, Sidi Bou Saïd, Korba et Zaghouan dans la carte. Ces suggestions de démonstration doivent être confirmées par un repérage et une vérification des autorisations.";
    if (/brouillon/.test(q))
      return (
        "Brouillon de démonstration — « " +
        project.title +
        " » est un " +
        project.format.toLowerCase() +
        " de " +
        project.duration +
        " minutes, situé en " +
        project.country +
        ". " +
        project.synopsis +
        " Budget cible : " +
        project.budget.toLocaleString("fr-FR") +
        " €. À relire et à compléter par l’équipe."
      );
    if (/élig|elig/.test(q))
      return "CNCI : compatibilité illustrative de 94 %. Institut Français : 87 %, mais le stade Production doit être confirmé. Un score ne remplace jamais une règle obligatoire. Aucune éligibilité réelle n’est attestée.";
    if (/date|éché|eche|planif/.test(q))
      return "Échéances de démonstration : CNCI le 15 décembre 2026, Institut Français le 30 janvier 2027. Prévoir une relecture deux semaines avant chaque date. Consultez toujours le règlement officiel.";
    if (/financ|fonds|opportun/.test(q))
      return "Sélection simulée : CNCI — développement, 94 % ; Institut Français — production, 87 %. Il manque le budget détaillé et la note d’intention. Les montants et dates sont des exemples, sans preuve vérifiée.";
    return (
      "Je peux vous accompagner sur le dossier, les financements, les festivals et les lieux de « " +
      project.title +
      " ». Cette réponse est simulée : aucun modèle IA n’est exécuté. Quel aspect souhaitez-vous explorer ?"
    );
  },
};
