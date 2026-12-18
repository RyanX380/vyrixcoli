/* ============================================================
   VyRixcoli — nouveau-dossier.js
   Page de création de dossier (étapes A et B).
   ============================================================ */

(function () {
    'use strict';

    document.addEventListener('DOMContentLoaded', function () {
        if (!Routage.proteger()) return;
        const u = Auth.utilisateurCourant();
        if (!u || u.role !== 'client') return;

        // Vérifier si on reprend un dossier existant
        const paramsReprendre = new URLSearchParams(window.location.search);
        const reprendreId = paramsReprendre.get('reprendre');

        // Afficher le formulaire
        afficherFormulaire();

        function afficherFormulaire() {
            const contenu = document.getElementById('contenu-nouveau');

            contenu.innerHTML =
                '<div class="stepper" style="margin-bottom:var(--espace-xl);">' +
                    '<div class="stepper-etape active" data-etape="1"><div class="stepper-cercle">1</div><span class="stepper-libelle">Informations</span></div>' +
                    '<div class="stepper-trait"></div>' +
                    '<div class="stepper-etape" data-etape="2"><div class="stepper-cercle">2</div><span class="stepper-libelle">Documents</span></div>' +
                    '<div class="stepper-trait"></div>' +
                    '<div class="stepper-etape" data-etape="3"><div class="stepper-cercle">3</div><span class="stepper-libelle">Transitaire</span></div>' +
                    '<div class="stepper-trait"></div>' +
                    '<div class="stepper-etape" data-etape="4"><div class="stepper-cercle">4</div><span class="stepper-libelle">Réponse</span></div>' +
                '</div>' +

                '<form id="form-nouveau" novalidate>' +

                    // ÉTAPE A : Informations du colis
                    '<div id="section-a" style="display:flex; flex-direction:column; gap:var(--espace-lg);">' +
                        '<fieldset class="form-section">' +
                            '<legend class="titre-section">Informations du colis</legend>' +

                            '<div class="grille-champs">' +
                                '<label>' +
                                    'Type de colis' +
                                    '<select id="colis-type" class="form-select" required>' +
                                        '<option value="">— Choisir —</option>' +
                                    '</select>' +
                                '</label>' +
                                '<label>' +
                                    'Description du contenu' +
                                    '<textarea id="colis-description" class="form-input" rows="3" placeholder="Ex. 5 t-shirts, 2 pantalons..." required style="height:auto; min-height:80px;"></textarea>' +
                                '</label>' +
                            '</div>' +

                            '<div class="grille-champs">' +
                                '<label>' +
                                    'Valeur (FCFA)' +
                                    '<input type="number" id="colis-valeur" class="form-input" min="0" placeholder="Ex: 85000" required>' +
                                '</label>' +
                                '<label>' +
                                    'Poids estimé (kg)' +
                                    '<input type="number" id="colis-poids" class="form-input" min="0" step="0.1" placeholder="Ex: 2.5" required>' +
                                '</label>' +
                            '</div>' +

                            '<div class="grille-champs">' +
                                '<label>' +
                                    'Pays d\'origine' +
                                    '<select id="colis-origine" class="form-select" required>' +
                                        '<option value="">— Choisir —</option>' +
                                        '<option value="FR">France</option>' +
                                        '<option value="CN">Chine</option>' +
                                        '<option value="US">États-Unis</option>' +
                                        '<option value="DE">Allemagne</option>' +
                                        '<option value="GB">Royaume-Uni</option>' +
                                        '<option value="IN">Inde</option>' +
                                        '<option value="TR">Turquie</option>' +
                                        '<option value="autre">Autre</option>' +
                                    '</select>' +
                                '</label>' +
                                '<label>' +
                                    'Pays de destination (UEMOA)' +
                                    '<select id="colis-destination" class="form-select" required>' +
                                        '<option value="">— Choisir —</option>' +
                                    '</select>' +
                                '</label>' +
                            '</div>' +

                            '<div class="grille-champs">' +
                                '<label>' +
                                    'Mode de transport' +
                                    '<select id="colis-transport" class="form-select" required>' +
                                        '<option value="">— Choisir —</option>' +
                                    '</select>' +
                                '</label>' +
                                '<label>' +
                                    'Date prévue d\'arrivée (optionnel)' +
                                    '<input type="date" id="colis-date" class="form-input">' +
                                '</label>' +
                            '</div>' +

                            '<fieldset class="form-section" style="margin-top:var(--espace-md);">' +
                                '<legend class="titre-section">Que comptez-vous faire de la marchandise ?</legend>' +
                                '<div id="intention-choix" class="liste-options" role="radiogroup" aria-label="Que comptez-vous faire de la marchandise ?"></div>' +
                                '<p class="aide-champ">Votre transitaire confirmera ensuite le régime douanier exact.</p>' +
                            '</fieldset>' +

                            '<fieldset class="form-section">' +
                                '<legend class="titre-section">Adresse de livraison</legend>' +
                                '<div class="grille-champs">' +
                                    '<label>' +
                                        'Nom complet' +
                                        '<input type="text" id="coord-nom" class="form-input" placeholder="Nom du destinataire" required>' +
                                    '</label>' +
                                    '<label>' +
                                        'Téléphone' +
                                        '<input type="tel" id="coord-telephone" class="form-input" placeholder="Indicatif + numéro" required>' +
                                    '</label>' +
                                '</div>' +
                                '<label>' +
                                    'Adresse complète' +
                                    '<textarea id="coord-adresse" class="form-input" rows="2" placeholder="Rue, quartier..." required style="height:auto; min-height:60px;"></textarea>' +
                                '</label>' +
                                '<div class="grille-champs">' +
                                    '<label>' +
                                        'Ville' +
                                        '<input type="text" id="coord-ville" class="form-input" placeholder="Ville" required>' +
                                    '</label>' +
                                    '<label>' +
                                        'Instructions (optionnel)' +
                                        '<input type="text" id="coord-instructions" class="form-input" placeholder="Ex. Code porte, étage...">' +
                                    '</label>' +
                                '</div>' +
                            '</fieldset>' +

                            '<button type="button" class="btn btn-primary btn-pleine" id="btn-continuer">Continuer vers les documents →</button>' +
                        '</fieldset>' +
                    '</div>' +

                    // ÉTAPE B : Documents
                    '<div id="section-b" style="display:none;">' +
                        '<div class="alerte alerte-warning">' +
                            '<span><strong>Liste indicative, à confirmer avec votre transitaire et la douane.</strong></span>' +
                        '</div>' +
                        '<div id="documents-contenu"></div>' +
                        '<button type="button" class="btn btn-secondary" id="btn-retour-a" style="color:var(--lien); border-color:var(--lien);">← Modifier les informations</button>' +
                        '<button type="button" class="btn btn-primary btn-pleine" id="btn-voir-transitaires">Voir les transitaires disponibles</button>' +
                    '</div>' +
                '</form>';

            // Remplir les selects
            const selType = document.getElementById('colis-type');
            const selDest = document.getElementById('colis-destination');
            const selTransport = document.getElementById('colis-transport');
            CONFIG.TYPES_COLIS.forEach(t => selType.insertAdjacentHTML('beforeend', '<option value="' + t.id + '">' + t.libelle + '</option>'));
            CONFIG.PAYS_UEMOA.forEach(p => selDest.insertAdjacentHTML('beforeend', '<option value="' + p.code + '">' + p.nom + '</option>'));
            CONFIG.MODES_TRANSPORT.forEach(m => selTransport.insertAdjacentHTML('beforeend', '<option value="' + m.id + '">' + m.libelle + '</option>'));

            /* Intentions (régimes douaniers) : le client choisit ce qu'il
               veut faire de sa marchandise, jamais un code de douane. */
            const zoneIntention = document.getElementById('intention-choix');
            if (zoneIntention && Api.listerRegimes) {
                Api.listerRegimes().then(r => {
                    zoneIntention.innerHTML = (r.intentions || []).map(i =>
                        '<label><input type="radio" name="intention" value="' + i.id + '"' +
                        (i.id === (r.intentionDefaut || 'garder') ? ' checked' : '') + '> ' +
                        i.libelle + '</label>'
                    ).join('');
                }).catch(() => { /* sans serveur, pas d'intentions */ });
            }

            // Préremplir depuis le compte
            document.getElementById('coord-nom').value = u.nom || '';
            document.getElementById('coord-telephone').value = u.telephone || '';

            // Validation en direct
            document.getElementById('form-nouveau').addEventListener('input', function (e) {
                if (e.target.classList.contains('form-input') || e.target.classList.contains('form-select')) {
                    if (e.target.value) e.target.classList.remove('erreur');
                }
            });

            // Continuer (étape A → B)
            document.getElementById('btn-continuer').addEventListener('click', function () {
                // Valider
                let premierErreur = null;
                const champsA = ['colis-type', 'colis-description', 'colis-valeur', 'colis-poids', 'colis-origine', 'colis-destination', 'colis-transport', 'coord-nom', 'coord-telephone', 'coord-adresse', 'coord-ville'];
                champsA.forEach(id => {
                    const el = document.getElementById(id);
                    if (!el.value.trim()) {
                        el.classList.add('erreur');
                        if (!premierErreur) premierErreur = el;
                    } else {
                        el.classList.remove('erreur');
                    }
                });
                if (premierErreur) { premierErreur.focus(); premierErreur.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }

                /* Date de commande : saisie libre, mais jamais dans
                   le futur (le serveur revérifie à la création). */
                const dateCmd = document.getElementById('colis-date').value;
                if (dateCmd && dateCmd > new Date().toISOString().slice(0, 10)) {
                    alert('La date de commande ne peut pas être dans le futur.');
                    const champDate = document.getElementById('colis-date');
                    champDate.focus();
                    champDate.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    return;
                }

                // Réduire la section A en récapitulatif
                reduireSectionA();
                // Afficher la section B
                document.getElementById('section-b').style.display = 'flex';
                document.getElementById('section-b').style.flexDirection = 'column';
                document.getElementById('section-b').style.gap = 'var(--espace-lg)';
                document.getElementById('section-b').scrollIntoView({ behavior: 'smooth', block: 'start' });
                afficherDocuments();
            });

            // Retour vers A
            document.getElementById('btn-retour-a').addEventListener('click', function () {
                document.getElementById('section-a').style.display = 'flex';
                document.getElementById('section-a').style.flexDirection = 'column';
                document.getElementById('section-a').style.gap = 'var(--espace-lg)';
                document.getElementById('section-b').style.display = 'none';
                document.getElementById('section-a').scrollIntoView({ behavior: 'smooth', block: 'start' });
            });

            // Voir les transitaires
            document.getElementById('btn-voir-transitaires').addEventListener('click', function () {
                // Sauvegarder le brouillon
                const dossierId = sauvegarderBrouillon();
                window.location.href = VYR.prefixe() + 'transitaires-disponibles.html?dossier=' + dossierId;
            });
        }

        function reduireSectionA() {
            const sectionA = document.getElementById('section-a');
            sectionA.style.display = 'none';
        }

        /* Pièces exigées : une seule source (data/pieces.json, servie par
           /api/pieces). Repli sur CONFIG tant que la réponse n'est pas là. */
        let PIECES_API = null;
        if (Api.listerPieces) {
            Api.listerPieces().then(p => { PIECES_API = p; }).catch(() => { });
        }
        function piecesDe(typeId) {
            if (PIECES_API && PIECES_API[typeId]) return PIECES_API[typeId];
            const t = CONFIG.TYPES_COLIS.find(x => x.id === typeId) || {};
            return {
                documentsRequis: t.documentsRequis || [],
                documentsOptionnels: t.documentsOptionnels || []
            };
        }

        function afficherDocuments() {
            const typeId = document.getElementById('colis-type').value;
            const pieces = piecesDe(typeId);

            const tous = [
                ...pieces.documentsRequis.map(d => ({ ...d, obligatoire: true })),
                ...(pieces.documentsOptionnels || []).map(d => ({ ...d, obligatoire: false }))
            ];

            const conteneur = document.getElementById('documents-contenu');
            conteneur.innerHTML = '';

            tous.forEach((doc, idx) => {
                const bloc = document.createElement('fieldset');
                bloc.className = 'form-section';
                bloc.innerHTML =
                    '<legend class="titre-section">' + (doc.obligatoire ? '♦ ' : '◇ ') + doc.nom + ' ' + (doc.obligatoire ? '<span class="requis">*</span>' : '<span class="opt">(optionnel)</span>') + '</legend>' +
                    '<p class="desc-section">' + doc.aide + '</p>' +
                    '<p style="font-size:.78rem; color:var(--gris-clair); margin:0 0 var(--espace-md);">Formats acceptés : PDF, JPG, PNG — Taille max : 5 Mo</p>' +
                    '<div class="dropzone" data-doc="' + doc.nom + '" data-obligatoire="' + doc.obligatoire + '" style="padding:var(--espace-md); cursor:pointer; border:2px dashed var(--cyan); border-radius:var(--rayon-md); background:rgba(0,180,216,.04); transition:all var(--transition-fast);">' +
                        '<p style="margin:0; text-align:center;"><strong>Cliquez pour déposer</strong> ou glissez-déposez ici</p>' +
                        '<input type="file" accept=".pdf,.jpg,.jpeg,.png" style="display:none;">' +
                    '</div>' +
                    '<div class="documents-liste" style="display:none; flex-direction:column; gap:var(--espace-sm); margin-top:var(--espace-md);"></div>';
                conteneur.appendChild(bloc);

                // Interactions dropzone
                const dropzone = bloc.querySelector('.dropzone');
                const input = dropzone.querySelector('input[type="file"]');
                const liste = bloc.querySelector('.documents-liste');

                dropzone.addEventListener('click', function () { input.click(); });
                input.addEventListener('change', function () {
                    if (input.files[0]) traiterFichier(input.files[0], doc.nom, dropzone, liste);
                });
                dropzone.addEventListener('dragover', function (e) { e.preventDefault(); dropzone.style.background = 'rgba(0,180,216,.1)'; });
                dropzone.addEventListener('dragleave', function () { dropzone.style.background = 'rgba(0,180,216,.04)'; });
                dropzone.addEventListener('drop', function (e) {
                    e.preventDefault();
                    dropzone.style.background = 'rgba(0,180,216,.04)';
                    if (e.dataTransfer.files[0]) traiterFichier(e.dataTransfer.files[0], doc.nom, dropzone, liste);
                });
            });

            mettreAJourBarre();
        }

        /* Les vrais fichiers, conservés pour être envoyés au
           serveur juste après la création du dossier. Avant, seul
           le nom était affiché et le fichier ne partait jamais. */
        const fichiersReels = [];

        function traiterFichier(fichier, nomDoc, dropzone, liste) {
            const ext = fichier.name.split('.').pop().toLowerCase();
            if (!CONFIG.DOC_FORMATS_AUTORISES.includes(ext)) {
                alert('Format non accepté. Formats : ' + CONFIG.DOC_FORMATS_AUTORISES.join(', '));
                return;
            }
            if (fichier.size > CONFIG.DOC_TAILLE_MAX_MO * 1024 * 1024) {
                alert('Fichier trop lourd (max ' + CONFIG.DOC_TAILLE_MAX_MO + ' Mo).');
                return;
            }
            fichiersReels.push({ fichier: fichier, nom: nomDoc });
            dropzone.style.display = 'none';
            liste.style.display = 'flex';
            liste.innerHTML =
                '<div class="document-item" style="display:flex; align-items:center; gap:var(--espace-md); background:var(--surface); border:1px solid var(--bordure); border-radius:var(--rayon-md); padding:var(--espace-md);">' +
                    '<div class="document-icone" style="width:40px; height:40px; border-radius:var(--rayon-sm); background:rgba(0,180,216,.1); display:flex; align-items:center; justify-content:center; color:var(--cyan); flex-shrink:0;"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="width:20px; height:20px;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg></div>' +
                    '<div class="document-info" style="flex:1; min-width:0;"><div class="document-nom" style="font-weight:600; font-size:.9rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">' + fichier.name + '</div><div class="document-meta" style="font-size:.75rem; color:var(--gris-clair);">' + (fichier.size / 1024).toFixed(1) + ' Ko • ' + ext.toUpperCase() + '</div></div>' +
                    '<button type="button" class="document-supprimer" style="background:none; border:none; color:var(--rouge); cursor:pointer; padding:.5rem; min-width:44px; min-height:44px; display:inline-flex; align-items:center; justify-content:center;" title="Supprimer"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="width:18px; height:18px;"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>' +
                '</div>';
            liste.querySelector('.document-supprimer').addEventListener('click', function () {
                const i = fichiersReels.findIndex(x => x.nom === nomDoc);
                if (i >= 0) fichiersReels.splice(i, 1);
                dropzone.style.display = 'block';
                liste.style.display = 'none';
                liste.innerHTML = '';
                mettreAJourBarre();
            });
            mettreAJourBarre();
        }

        function mettreAJourBarre() {
            const typeId = document.getElementById('colis-type').value;
            const pieces = piecesDe(typeId);
            const tous = [...pieces.documentsRequis, ...(pieces.documentsOptionnels || [])];
            const dropzones = document.querySelectorAll('.dropzone');
            const remplis = tous.filter((doc, idx) => dropzones[idx] && dropzones[idx].style.display === 'none').length;
            // Mettre à jour le bouton
            const btn = document.getElementById('btn-voir-transitaires');
            const manquants = pieces.documentsRequis.filter((doc, idx) => {
                const dz = document.querySelectorAll('.dropzone')[idx];
                return dz && dz.style.display !== 'none';
            });
            btn.disabled = manquants.length > 0;
            btn.style.opacity = manquants.length > 0 ? 0.5 : 1;
            btn.textContent = manquants.length > 0
                ? 'Documents obligatoires manquants (' + manquants.length + ')'
                : 'Voir les transitaires disponibles';
        }

        async function sauvegarderBrouillon() {
            // Créer ou mettre à jour le dossier en brouillon
            const typeId = document.getElementById('colis-type').value;
            const pieces = piecesDe(typeId);
            const dropzones = document.querySelectorAll('.dropzone');
            const documents = [];
            if (pieces) {
                [...pieces.documentsRequis, ...(pieces.documentsOptionnels || [])].forEach((doc, idx) => {
                    const dz = dropzones[idx];
                    if (dz && dz.style.display === 'none') {
                        const nom = dz.querySelector('.document-nom');
                        if (nom) documents.push({ nom: doc.nom, format: 'pdf', taille: 1024 });
                    }
                });
            }

            const dossier = await Api.creerDossier({
                clientId: u.id,
                transitaireId: null,
                colis: {
                    type: typeId,
                    description: document.getElementById('colis-description').value,
                    valeur: parseFloat(document.getElementById('colis-valeur').value) || 0,
                    devise: 'FCFA',
                    poids: parseFloat(document.getElementById('colis-poids').value) || 0,
                    paysOrigine: document.getElementById('colis-origine').value,
                    paysDestination: document.getElementById('colis-destination').value,
                    modeTransport: document.getElementById('colis-transport').value,
                    /* Date de commande : sert de point de départ à
                       l'estimation de livraison calculée par le
                       serveur (et de critère de recherche sur la
                       page suivi). */
                    dateCommande: document.getElementById('colis-date').value || '',
                    intention: (document.querySelector('input[name="intention"]:checked') || {}).value || 'garder'
                },
                coordonnees: {
                    nom: document.getElementById('coord-nom').value,
                    telephone: document.getElementById('coord-telephone').value,
                    adresse: document.getElementById('coord-adresse').value,
                    ville: document.getElementById('coord-ville').value,
                    instructions: document.getElementById('coord-instructions').value
                },
                documents: documents
            });
            /* Le dossier existe : on peut y verser les pièces. Un
               échec ici ne doit pas faire perdre le dossier — on le
               signale et on continue. */
            if (fichiersReels.length) {
                try {
                    await Api.envoyerDocuments(dossier.id, fichiersReels);
                } catch (e) {
                    alert('Dossier créé, mais ' + e.message);
                }
            }
            return dossier.id;
        }

        // Charger un brouillon si reprise
        if (reprendreId) {
            const d = Api.dossierParId(reprendreId, u.id, 'client');
            if (d) {
                document.getElementById('colis-type').value = d.colis.type || '';
                document.getElementById('colis-description').value = d.colis.description || '';
                document.getElementById('colis-valeur').value = d.colis.valeur || '';
                document.getElementById('colis-poids').value = d.colis.poids || '';
                document.getElementById('colis-origine').value = d.colis.paysOrigine || '';
                document.getElementById('colis-destination').value = d.colis.paysDestination || '';
                document.getElementById('colis-transport').value = d.colis.modeTransport || '';
                document.getElementById('colis-date').value = d.colis.dateCommande || '';
                const radioIntention = document.querySelector('input[name="intention"][value="' + (d.colis.intention || 'garder') + '"]');
                if (radioIntention) radioIntention.checked = true;
                if (d.coordonnees) {
                    document.getElementById('coord-nom').value = d.coordonnees.nom || '';
                    document.getElementById('coord-telephone').value = d.coordonnees.telephone || '';
                    document.getElementById('coord-adresse').value = d.coordonnees.adresse || '';
                    document.getElementById('coord-ville').value = d.coordonnees.ville || '';
                    document.getElementById('coord-instructions').value = d.coordonnees.instructions || '';
                }
            }
        }
    });
})();
