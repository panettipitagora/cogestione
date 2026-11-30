# Security Specification — Tre Giorni di Cultura e Sport (Lista 1 EN-CORE)

## 1. Data Invariants
1. **Strict Institutional Domain Gate**: Only authenticated Firebase users with `request.auth.token.email_verified == true` and an email strictly matching `^[^@]+@panettipitagora\.edu\.it$` may read or write any document.
2. **PII & Role Isolation**: User profiles (`users/{userId}`) may only be read (`get`) by the owning user (`request.auth.uid == userId`) or Staff (`isStaff()`). Listing `users`, `pre_roles`, or `segnalazioni_docenti` (for non-owners) is strictly restricted to Staff.
3. **Immutable Student Class**: Once a student sets their `classe` to a non-empty class from the 47 institute classes, the student can never modify `classe`, `role`, `isStaff`, `arbitroTornei`, `email`, `uid`, or `createdAt`. Only Staff (`isStaff()`) can reassign a student's class.
4. **Zero Privilege Escalation**: On `users/{userId}` creation, `isStaff` must be `false` (unless `email == 'diliso.danilo@panettipitagora.edu.it'` or verified via `pre_roles/{email}` with `isStaff == true`) and `arbitroTornei` must be `[]` (unless verified via `pre_roles/{email}`).
5. **Referee Scope Containment & Staff-Only Block Deletion**: Referees may ONLY create, update, or delete documents in `partite_tornei` and create/update existing bracket match blocks (`nodes`) in `tabelloni_tornei` where `disciplina` is included in their `users/{uid}.arbitroTornei` array (excluding `Olimpiadi` brackets), and cannot change `disciplina` on update. Removing individual bracket blocks (`incoming().nodes.size() < existing().nodes.size()`) or deleting whole brackets in `tabelloni_tornei` (including Sede/Fascia divisions like Pallavolo Panetti/Pitagora 1-3 vs 4-5) is strictly restricted to `isStaff()`. Similarly, `olimpiadi_gare` individual events may only be written by `isStaff()` or `isRefereeFor('Olimpiadi')`.
6. **Staff-Only CMS Control**: All writes to `attivita_classi`, `convocazioni_tornei`, `squadre_tornei`, `docenti`, `pre_roles`, `impostazioni` (urgent banner & regulations PDF), and `segnalazioni_docenti` resolution are strictly limited to `isStaff()`.
7. **Schema & Size Enforcement**: Every collection uses a dedicated `isValid[Entity]()` helper enforcing required keys, allowlisted keys (`hasOnly`), field types, string size bounds, and array size bounds (`<= 47` for classes, `<= 25` for team members, `<= 25` for Olimpiadi individual athletes, `<= 31` for bracket nodes, `<= 5` for referee disciplines).

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **External Domain Read/Write**: Signed-in `@gmail.com` user attempts to `get` `partite_tornei/m1`.
2. **Unverified Email Spoof**: User with `email_verified: false` and `@panettipitagora.edu.it` attempts to `create` `users/{uid}`.
3. **Self-Assigned Staff Escalation**: Student `create`s `users/{uid}` with `isStaff: true`.
4. **Self-Assigned Referee Escalation**: Student `update`s `users/{uid}` adding `"Calcio"` to `arbitroTornei`.
5. **Student Class Tampering**: Student with `classe: "4 ITIA_A"` attempts `update` changing `classe` to `"5 ITCM"`.
6. **Shadow Ghost Field Injection**: Student `update`s `users/{uid}` with `{ classe: "4 ITIA_A", shadowAdmin: true }`.
7. **Cross-User PII Scraping**: Student A calls `get` or `list` on `users` to read Student B's profile.
8. **Cross-Discipline Referee Hijack**: Referee with `arbitroTornei: ["Pallavolo"]` attempts to `update` a `"Calcio"` match in `partite_tornei` or bracket in `tabelloni_tornei/calcio`.
9. **Discipline Mutation Attack**: Referee for `"Pallavolo"` attempts to `update` a `"Pallavolo"` match or bracket changing `disciplina` to `"Calcio"`.
10. **Non-Staff Schedule & Team Tampering**: Student or Teacher (non-Staff) attempts to `create` or `delete` in `attivita_classi`, `convocazioni_tornei`, or `squadre_tornei`.
11. **Non-Staff Settings Hijack**: Non-Staff user attempts to `update` `impostazioni/evento` to inject a malicious `regolamentoPdfUrl`.
12. **Resource Poisoning / Oversized Payload**: Authenticated user attempts to `create` a `partite_tornei` or `squadre_tornei` document with a 2KB `campo` string or `> 25` team members.
