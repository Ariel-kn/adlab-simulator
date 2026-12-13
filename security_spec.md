# Spécification de Sécurité Firestore — AdLab Espace Formateur

## 1. Invariants de Données & Contrôle d'Accès (RBAC)
1. **Isolation PII Utilisateur** : Un document `/users/{uid}` contenant email et profil ne peut être lu ou modifié que par son propriétaire (`request.auth.uid == uid`) ou par l'administrateur formateur vérifié (`isAdmin()`). Aucune lecture globale `list` n'est autorisée sur `/users`.
2. **Propriété des Cohortes (`/cohorts/{classCode}`)** : Chaque cohorte possède un `trainerUid` immuable et un `classCode` normalisé (`^[A-Z0-9_-]{2,40}$`). Seul le `trainerUid` propriétaire (ou `isAdmin()`) peut lister, modifier ou supprimer ses cohortes.
3. **Master Gate sur les Soumissions (`/cohorts/{classCode}/submissions/{submissionId}`)** : Une soumission ne peut pas exister sans une cohorte parente valide (`exists(/databases/$(database)/documents/cohorts/$(classCode))`).
4. **Cloisonnement Apprenant vs Formateur** :
   - Un apprenant authentifié (`email_verified == true`) ne peut créer ou mettre à jour que sa propre soumission (`ownerUid == request.auth.uid`), ne peut lire que ses propres soumissions, et ne peut jamais modifier `trainerReview`, `ownerUid`, `classCode`, `source` ou `submittedAt`.
   - Une fois une soumission marquée `trainerReview.status == 'validated'`, l'apprenant ne peut plus la modifier (verrouillage d'état terminal) sauf si le formateur la repasse en `needs_revision` ou par dérogation admin.
   - Seul le formateur propriétaire de la cohorte (vérifié par `get()` sur `/cohorts/$(classCode)`) ou `isAdmin()` peut lister toutes les soumissions de la cohorte, importer des `.json` (`source == 'json_import'`) et modifier `trainerReview`.
5. **Intégrité Temporelle & Taille** : Tous les horodatages `createdAt` / `submittedAt` / `updatedAt` imposent `request.time`. Chaque chaîne et identifiant est borné en longueur et format pour bloquer les attaques de saturation.

## 2. Les 12 Payloads Malveillants ("Dirty Dozen")
1. **Shadow Field Injection** : Ajout d'un champ fantôme `isAdmin: true` ou `role: 'trainer'` lors de la création de `/users/{uid}` → Rejeté par `keys().hasOnly(...)` et `incoming().role == 'learner'`.
2. **Email Spoofing sans vérification** : Requête avec email admin mais `email_verified: false` → Rejeté par `request.auth.token.email_verified == true`.
3. **Blanket User Scrape (`list /users`)** : Requête `getDocs(collection(db, 'users'))` → Rejeté par `allow list: if false;`.
4. **Orphan Submission** : Création d'une soumission dans `/cohorts/INEXISTANT/submissions/sub1` → Rejeté par `exists(/cohorts/INEXISTANT)`.
5. **Learner Self-Validation** : Un apprenant tente d'envoyer `trainerReview: { status: 'validated', comment: '20/20', trainerGrade: 100 }` à la création → Rejeté par `incoming().trainerReview.status == 'pending' && incoming().trainerReview.comment == ''`.
6. **Grade Tampering on Update** : Un apprenant tente de modifier `trainerReview.trainerGrade` lors d'un `update` → Rejeté par `affectedKeys().hasOnly(...)`.
7. **Terminal State Bypass** : Un apprenant tente de modifier sa copie après `trainerReview.status == 'validated'` → Rejeté par `existing().trainerReview.status != 'validated'`.
8. **Cross-Student Snooping (`list` sans filtre ou `get` copie d'un pair)** : Un étudiant B tente de lire `/cohorts/MKT-2026/submissions/etudiant-A` → Rejeté (`ownerUid != request.auth.uid` et non `trainerUid`).
9. **ID Poisoning** : Document ID de 2 Ko ou contenant des caractères spéciaux (`/..%20`) → Rejeté par `isValidId()` / `isValidClassCode()`.
10. **OwnerUid Hijacking** : Un utilisateur modifie `ownerUid` ou `submittedAt` lors d'un `update` → Rejeté par vérification d'immuabilité.
11. **Client Timestamp Spoofing** : Envoi d'un timestamp falsifié dans le futur/passé au lieu de `serverTimestamp()` → Rejeté par `== request.time`.
12. **Cohort Hijacking** : Un tiers tente de modifier `trainerUid` sur `/cohorts/{classCode}` → Rejeté par `incoming().trainerUid == existing().trainerUid`.
13. **Politique IA Non-PII (`/cohort_policies/{classCode}`)** : Ne contient aucune donnée personnelle (`classCode`, `aiHelpBlocked`, `updatedAt`). Lecture directe `get` uniquement par code session valide (`list: false` pour bloquer toute énumération), écriture strictement réservée au `trainerUid` propriétaire de la cohorte ou à `isAdmin()`.

