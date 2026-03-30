PRD — Generatore Quiz da YAML con valutazione multilivello

1. Nome progetto

IT Skill Assessment Generator

2. Obiettivo

Realizzare un’applicazione che, a partire da un file YAML contenente una tassonomia di argomenti, generi automaticamente per ogni argomento 4 domande tramite GenAI, con mix di:
	•	domande a risposta multipla
	•	domande a risposta aperta

L’applicazione deve poi:
	•	somministrare il quiz
	•	valutare i risultati per:
	•	domanda
	•	argomento
	•	capitolo
	•	macro area
	•	produrre una valutazione finale completa
	•	generare diverse sezioni di report, profilo competenze, attestato e sintesi stile CV

Il sistema deve usare:
	•	Ollama come provider LLM locale
	•	localStorage come persistenza principale lato client
	•	un piccolo DB locale opzionale per caching/indicizzazione se necessario

⸻

3. Contesto

L’input è un file .yml con struttura gerarchica di conoscenze, ad esempio:
	•	macro area
	•	capitolo
	•	sotto-capitolo
	•	argomento finale

Ogni foglia finale del file YAML rappresenta un argomento valutabile.

Esempio:
	•	networking > fundamentals > dns
	•	security > email_security > dmarc
	•	development > languages > python

⸻

4. Problema da risolvere

Trasformare una tassonomia statica in un motore di assessment che:
	1.	interpreta il file YAML
	2.	estrae gli argomenti finali
	3.	genera quiz coerenti e non banali
	4.	valuta in modo pesato la conoscenza
	5.	aggrega i risultati a più livelli
	6.	produce un profilo finale utilizzabile come:
	•	autovalutazione
	•	attestato interno
	•	skill profile
	•	base per CV tecnico

⸻

5. Obiettivi funzionali

5.1 Import YAML

L’utente carica un file YAML contenente la tassonomia.

Il sistema deve:
	•	leggere il file
	•	validarne la sintassi
	•	normalizzare la struttura
	•	estrarre tutti i nodi foglia
	•	salvare il parsing in localStorage

5.2 Estrazione gerarchia

Per ogni nodo finale il sistema deve conoscere:
	•	macro_area
	•	chapter
	•	subchapter opzionale
	•	topic_id
	•	topic_label
	•	full_path

{
  "macro_area": "networking",
  "chapter": "fundamentals",
  "topic_id": "networking.fundamentals.dns",
  "topic_label": "dns",
  "full_path": ["networking", "fundamentals", "dns"]
}

5.3 Generazione domande

Per ogni argomento devono essere generate 4 domande:
	1.	base / definizione
	2.	comprensione
	3.	applicazione
	4.	scenario / troubleshooting

Ogni set deve includere almeno:
	•	2 domande a risposta multipla
	•	1 domanda aperta
	•	la quarta può essere multipla o aperta in base al topic

Le domande devono essere:
	•	pertinenti
	•	progressive per difficoltà
	•	tecnicamente corrette
	•	formulate in lingua italiana
	•	valutabili automaticamente

5.4 Tipologie di risposta

Supportare:

Risposta multipla
Campi richiesti:
	•	testo domanda
	•	4 opzioni
	•	indice risposta corretta
	•	spiegazione breve

Risposta aperta
Campi richiesti:
	•	testo domanda
	•	risposta attesa
	•	criteri di valutazione
	•	keyword obbligatorie
	•	keyword opzionali
	•	rubric di scoring

5.5 Valutazione pesata

Le domande non hanno tutte lo stesso peso.

Schema consigliato:
	•	base = 0.65
	•	comprensione = 1.00
	•	applicazione = 1.50
	•	troubleshooting = 1.85

Totale massimo per argomento = 5.00

5.6 Livelli di valutazione

Il sistema deve calcolare score per:

Livello domanda
	•	corretto / errato / parziale
	•	punteggio ottenuto
	•	spiegazione feedback

Livello argomento
	•	somma punteggi delle 4 domande
	•	percentuale sul massimo
	•	livello competenza

Livello capitolo
Media pesata di tutti gli argomenti appartenenti allo stesso capitolo

Livello macro area
Media pesata dei capitoli della stessa macro area

Livello finale complessivo
Media pesata globale con report completo

5.7 Report finale

Generare almeno queste sezioni:
	1.	Intestazione valutazione
	2.	Punteggio complessivo
	3.	Livello complessivo
	4.	Risultati per macro area
	5.	Risultati per capitolo
	6.	Risultati per argomento
	7.	Punti di forza
	8.	Aree da migliorare
	9.	Profilo sintetico stile CV
	10.	Attestato / riepilogo finale
	11.	Suggerimenti di studio successivi

⸻

6. Requisiti non funzionali

6.1 Architettura

App web client-first.

Stack suggerito:
	•	frontend: React / Next.js oppure Vite + React
	•	parser YAML: js-yaml
	•	LLM provider: Ollama
	•	persistence: localStorage
	•	cache/index DB opzionale: IndexedDB o localStorage strutturato

6.2 Offline-first

Il sistema deve poter funzionare localmente con Ollama disponibile in LAN o localhost.

6.3 Privacy

Nessun invio obbligatorio a provider cloud. Tutte le generazioni e le valutazioni possono restare locali.

6.4 Robustezza
	•	rigenerazione domande per topic
	•	caching delle domande già generate
	•	prevenzione duplicati
	•	validazione JSON dell’output LLM
	•	fallback se LLM produce output invalido

⸻

7. Esperienza utente

7.1 Flusso utente
	1.	carica file YAML
	2.	il sistema mostra albero argomenti
	3.	l’utente seleziona:
	•	tutte le macro aree
	•	una macro area
	•	uno o più capitoli
	•	uno o più argomenti
	4.	il sistema genera quiz con Ollama
	5.	l’utente risponde
	6.	il sistema valuta
	7.	il sistema salva risultati in localStorage
	8.	il sistema mostra dashboard finale
	9.	l’utente esporta attestato/report/CV summary

⸻

8. Modello dati

8.1 Topic normalizzato

{
  "id": "networking.fundamentals.dns",
  "label": "dns",
  "macroArea": "networking",
  "chapter": "fundamentals",
  "subchapter": null,
  "path": ["networking", "fundamentals", "dns"]
}

8.2 Question model

{
  "id": "networking.fundamentals.dns.q1",
  "topicId": "networking.fundamentals.dns",
  "questionType": "multiple_choice",
  "skillType": "base",
  "weight": 0.65,
  "text": "Cos'è il DNS?",
  "options": [
    "Un protocollo di streaming",
    "Un sistema di risoluzione nomi",
    "Un firewall",
    "Un file system"
  ],
  "correctIndex": 1,
  "explanation": "Il DNS traduce nomi di dominio in indirizzi IP."
}

8.3 Open question model

{
  "id": "networking.fundamentals.dns.q4",
  "topicId": "networking.fundamentals.dns",
  "questionType": "open",
  "skillType": "troubleshooting",
  "weight": 1.85,
  "text": "Un dominio risolve in modo intermittente. Quali cause tecniche sospetti?",
  "expectedAnswer": "Problemi di propagazione DNS, cache stale, record incoerenti, split-horizon DNS o nameserver mal configurati.",
  "keywordsRequired": ["propagazione", "cache", "record"],
  "keywordsOptional": ["split horizon", "nameserver", "ttl"],
  "rubric": {
    "full": "Identifica almeno 3 cause tecniche plausibili",
    "partial": "Identifica 1 o 2 cause plausibili",
    "none": "Risposta vaga o non pertinente"
  }
}

8.4 Attempt model

{
  "attemptId": "attempt_2026_03_28_001",
  "userId": "local_user",
  "startedAt": "2026-03-28T10:00:00Z",
  "completedAt": "2026-03-28T10:35:00Z",
  "selectedTopics": ["networking.fundamentals.dns"],
  "answers": [],
  "scores": {}
}

9. Regole di scoring

9.1 Multipla
	•	corretta = 100% del peso
	•	errata = 0

9.2 Aperta
	•	completa = 100% del peso
	•	parziale = 50% del peso
	•	insufficiente = 0

Volendo:
	•	eccellente = 100%
	•	buona ma incompleta = 70%
	•	minima = 40%
	•	nulla = 0

9.3 Formula argomento

topic_score = somma_punteggi_domande / 5.00 * 100

9.4 Formula capitolo

chapter_score = media pesata dei topic_score del capitolo

9.5 Formula macro area

macro_area_score = media pesata dei chapter_score

9.6 Formula finale

final_score = media pesata delle macro aree selezionate


⸻

10. Soglie livello

0–24   = Nessuna evidenza
25–44  = Base
45–64  = Base operativa
65–79  = Intermedio
80–89  = Avanzato
90–100 = Molto avanzato

11. Sezioni output finale

11.1 Executive summary
	•	nome assessment
	•	data
	•	totale argomenti valutati
	•	score finale
	•	livello finale

11.2 Risultati per macro area

Tabella con:
	•	macro area
	•	score
	•	livello
	•	numero argomenti

11.3 Risultati per capitolo

Tabella con:
	•	capitolo
	•	score
	•	punti forti
	•	gap

11.4 Risultati per argomento

Per ogni topic:
	•	score su 5
	•	percentuale
	•	livello
	•	esito delle 4 domande
	•	feedback breve

11.5 Strengths

Elenco dei topic migliori

11.6 Improvement areas

Elenco dei topic peggiori

11.7 Profilo stile CV

Testo automatico, ad esempio:

Profilo con buona padronanza di networking fundamentals, gestione DNS e concetti base di sicurezza email. Competenze intermedie in troubleshooting e amministrazione servizi. Aree da consolidare: cloud IAM, orchestration e database optimization.

11.8 Attestato
	•	nome assessment
	•	data
	•	punteggio finale
	•	livello
	•	macro aree valutate
	•	disclaimer: valutazione interna / autovalutazione, non certificazione ufficiale

⸻

12. localStorage schema

Chiavi suggerite:

quiz.taxonomy.raw
quiz.taxonomy.normalized
quiz.questions.byTopic
quiz.attempts
quiz.settings
quiz.reports
quiz.ollama.config

Esempio quiz.ollama.config

{
  "baseUrl": "http://localhost:11434",
  "model": "llama3.1:8b",
  "temperature": 0.4,
  "language": "it"
}

13. Integrazione Ollama

13.1 Requisiti

Il sistema deve chiamare Ollama via API HTTP locale.

Endpoint tipico
	•	POST /api/generate
oppure
	•	POST /api/chat

13.2 Compiti affidati a Ollama
	1.	generazione domande
	2.	generazione criteri per risposte aperte
	3.	valutazione semantica delle risposte aperte
	4.	sintesi finale report/CV/attestato

13.3 Vincoli output

L’LLM deve sempre rispondere in JSON valido secondo schema richiesto.

13.4 Strategie anti-errore
	•	retry con prompt di correzione
	•	parser JSON robusto
	•	validazione schema
	•	fallback locale se risposta non valida

⸻

14. Criteri di accettazione

Il sistema è accettato se:
	1.	importa correttamente un file YAML valido
	2.	estrae tutti i topic foglia
	3.	genera 4 domande per topic
	4.	produce almeno 2 multiple e 1 aperta per topic
	5.	valuta correttamente pesi e punteggi
	6.	aggrega per argomento, capitolo e macro area
	7.	salva tutto in localStorage
	8.	usa Ollama come provider funzionante
	9.	produce un report finale leggibile
	10.	produce un testo finale stile CV/attestato

⸻

Prompt master per costruire l’app

Usa questo prompt come prompt di progettazione/sviluppo per un agente AI o code generator.

Sei un senior full-stack engineer specializzato in applicazioni local-first, sistemi di assessment, parsing YAML e integrazione LLM locale tramite Ollama.

Obiettivo:
Costruire una web app che, dato un file YAML con una tassonomia gerarchica di argomenti, generi automaticamente quiz tecnici e valuti le risposte a più livelli.

Requisiti funzionali:
1. Importare un file YAML caricato dall’utente.
2. Parsare il file YAML e identificare tutti i nodi foglia come topic valutabili.
3. Per ogni topic generare 4 domande con GenAI tramite Ollama.
4. Le 4 domande devono coprire:
   - base/definizione
   - comprensione
   - applicazione
   - troubleshooting/scenario
5. Ogni topic deve includere:
   - almeno 2 domande a risposta multipla
   - almeno 1 domanda aperta
   - la quarta a scelta tra multipla o aperta in base al topic
6. Le domande devono essere in italiano.
7. Ogni domanda deve avere peso:
   - base = 0.65
   - comprensione = 1.00
   - applicazione = 1.50
   - troubleshooting = 1.85
8. Le risposte multiple si correggono automaticamente.
9. Le risposte aperte devono essere valutate usando Ollama, con esiti:
   - completo
   - parziale
   - insufficiente
   e conversione in punteggio coerente col peso.
10. Salvare configurazione, tassonomia, domande, tentativi, risultati e report in localStorage.
11. Calcolare score per:
   - domanda
   - argomento
   - capitolo
   - macro area
   - totale finale
12. Produrre un report finale con sezioni:
   - executive summary
   - risultati per macro area
   - risultati per capitolo
   - risultati per argomento
   - punti di forza
   - aree da migliorare
   - profilo sintetico stile CV
   - attestato finale
13. Usare Ollama come provider LLM configurabile via base URL e model name.
14. Validare sempre l’output LLM come JSON.
15. In caso di JSON invalido, tentare una correzione automatica o rigenerazione controllata.

Requisiti tecnici:
- frontend moderno in React o Next.js
- parser YAML: js-yaml
- persistenza primaria: localStorage
- possibilità di usare IndexedDB solo se necessario, ma localStorage resta obbligatorio
- architettura modulare
- tipizzazione forte se possibile
- UI semplice ma leggibile
- funzioni pure per scoring e aggregazioni
- componenti separati per:
  - upload YAML
  - topic explorer
  - quiz runner
  - scoring engine
  - report viewer
  - settings Ollama

Data model minimo:
- TaxonomyNode
- Topic
- Question
- Answer
- Attempt
- TopicScore
- ChapterScore
- MacroAreaScore
- FinalReport

Comportamento richiesto:
- estrai path completo del topic
- genera un topic_id stabile come percorso puntato, esempio networking.fundamentals.dns
- mantieni le relazioni gerarchiche
- consenti rigenerazione domande per un singolo topic
- usa caching locale per evitare di richiamare Ollama inutilmente
- consenti selezione parziale della tassonomia per creare quiz limitati

Formula scoring:
- score domanda multipla = peso o 0
- score domanda aperta = peso * coefficiente valutazione
- coefficiente aperta:
  - completo = 1.0
  - parziale = 0.5
  - insufficiente = 0
- score topic = somma dei punteggi / 5.00 * 100
- score capitolo = media pesata dei topic del capitolo
- score macro area = media pesata dei capitoli
- score finale = media pesata delle macro aree selezionate

Soglie livello:
- 0–24 = Nessuna evidenza
- 25–44 = Base
- 45–64 = Base operativa
- 65–79 = Intermedio
- 80–89 = Avanzato
- 90–100 = Molto avanzato

Output richiesto:
1. proponi architettura
2. proponi struttura cartelle
3. definisci tipi/interfacce
4. implementa parser YAML
5. implementa integrazione Ollama
6. implementa prompt per generare domande
7. implementa prompt per valutare risposte aperte
8. implementa scoring engine
9. implementa report generator
10. implementa persistenza localStorage
11. genera un primo MVP funzionante

Vincolo importante:
L’output delle chiamate LLM deve essere sempre JSON puro, senza markdown, senza commenti, senza testo extra.

Quando generi codice:
- scrivi file completi
- evita pseudo-codice
- usa nomi chiari
- prevedi gestione errori
- includi esempi di payload Ollama
- includi uno schema JSON di validazione per le domande e per la valutazione delle aperte


Prompt per generazione domande per topic

Sei un generatore di quiz tecnici in lingua italiana.

Riceverai:
- macro area
- capitolo
- eventuale sotto-capitolo
- topic id
- label argomento

Devi produrre esattamente 4 domande su quell’argomento.

Regole:
1. Le domande devono essere progressive:
   - base
   - comprensione
   - applicazione
   - troubleshooting
2. Almeno 2 domande devono essere multiple choice.
3. Almeno 1 domanda deve essere open-ended.
4. Le domande devono essere coerenti con il topic, senza uscire dal perimetro.
5. Le domande devono essere tecnicamente corrette e valutabili.
6. Le domande devono essere scritte in italiano chiaro.
7. Le opzioni delle multiple choice devono essere plausibili e non banali.
8. Per le domande aperte devi includere:
   - risposta attesa
   - keyword obbligatorie
   - keyword opzionali
   - rubric di correzione

Pesi:
- base = 0.65
- comprensione = 1.00
- applicazione = 1.50
- troubleshooting = 1.85

Restituisci solo JSON valido con questa struttura:

{
  "topicId": "string",
  "topicLabel": "string",
  "questions": [
    {
      "id": "string",
      "skillType": "base",
      "questionType": "multiple_choice",
      "weight": 0.65,
      "text": "string",
      "options": ["string", "string", "string", "string"],
      "correctIndex": 0,
      "explanation": "string"
    },
    {
      "id": "string",
      "skillType": "comprehension",
      "questionType": "multiple_choice",
      "weight": 1.0,
      "text": "string",
      "options": ["string", "string", "string", "string"],
      "correctIndex": 0,
      "explanation": "string"
    },
    {
      "id": "string",
      "skillType": "application",
      "questionType": "open",
      "weight": 1.5,
      "text": "string",
      "expectedAnswer": "string",
      "keywordsRequired": ["string"],
      "keywordsOptional": ["string"],
      "rubric": {
        "full": "string",
        "partial": "string",
        "none": "string"
      }
    },
    {
      "id": "string",
      "skillType": "troubleshooting",
      "questionType": "open",
      "weight": 1.85,
      "text": "string",
      "expectedAnswer": "string",
      "keywordsRequired": ["string"],
      "keywordsOptional": ["string"],
      "rubric": {
        "full": "string",
        "partial": "string",
        "none": "string"
      }
    }
  ]
}

Prompt per valutazione risposta aperta

Sei un valutatore tecnico rigoroso ma equo.

Riceverai:
- topic
- domanda
- risposta attesa
- keyword obbligatorie
- keyword opzionali
- rubric
- risposta dell’utente
- peso della domanda

Valuta la risposta dell’utente in base a accuratezza, pertinenza e completezza.

Classi possibili:
- full
- partial
- none

Coefficienti:
- full = 1.0
- partial = 0.5
- none = 0.0

Restituisci solo JSON valido:

{
  "evaluation": "full",
  "coefficient": 1.0,
  "awardedScore": 1.85,
  "feedbackShort": "Risposta corretta e completa.",
  "feedbackDetailed": "Hai identificato le cause principali e hai usato terminologia corretta.",
  "matchedRequiredKeywords": ["string"],
  "matchedOptionalKeywords": ["string"],
  "missingConcepts": ["string"]
}

Prompt per report finale

Sei un generatore di report di assessment tecnico.

Riceverai dati strutturati relativi a:
- punteggio finale
- risultati per macro area
- risultati per capitolo
- risultati per topic
- punti di forza
- aree deboli

Genera un output JSON con queste sezioni:
- executiveSummary
- strengths
- improvementAreas
- cvProfile
- certificateSummary
- nextStudySuggestions

Tono:
- professionale
- chiaro
- sintetico
- credibile
- non enfatico

Il testo deve dichiarare chiaramente che si tratta di assessment interno o autovalutazione e non di certificazione ufficiale.

Restituisci solo JSON valido.

