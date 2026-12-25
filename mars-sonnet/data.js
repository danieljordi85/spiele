// All texts. German (Swiss spelling), written for curious children from about 9.
const SOURCES = {
  power:   ['NASA: Warum Kernspaltung als Strom für den Mars (2024)', 'https://www.nasa.gov/wp-content/uploads/2024/12/acr24-mars-surface-power-decision.pdf'],
  power2:  ['NASA: Strom auf der Mars-Oberfläche, Vergleich Sonne und Reaktor', 'https://www.nasa.gov/wp-content/uploads/2025/02/2025-ia-workshop-wp-mars-surface-power.pdf'],
  moxie:   ['NASA/JPL: MOXIE macht Sauerstoff auf dem Mars', 'https://www.jpl.nasa.gov/news/nasas-oxygen-generating-experiment-moxie-completes-mars-mission/'],
  water:   ['NASA/JPL: Wo sollen Astronauten landen? Dem Wasser folgen', 'https://www.jpl.nasa.gov/news/where-should-future-astronauts-land-on-mars-follow-the-water/'],
  lda:     ['Universität Arizona: Die Gletscher unter dem Schutt sind sehr reines Eis', 'https://experts.arizona.edu/en/publications/high-ice-purity-of-martian-lobate-debris-aprons-at-the-regional-s/'],
  redwater:['RedWater: Wie man Wasser aus Mars-Eis holt', 'https://digitalcommons.mtu.edu/michigantech-p/15784'],
  fuel:    ['AIAA 2017: Treibstoff für den Rückflug auf dem Mars herstellen', 'https://sciences.ucf.edu/class/wp-content/uploads/sites/23/2017/02/An-ISRU-propellant-production-system-for-a-fully-fueled-Mars-Ascent-Vehicle-AIAA-2017-0423.pdf'],
  rad:     ['Fachartikel: Strahlung auf dem Mars (Curiosity-Messungen)', 'https://link.springer.com/article/10.1007/s00159-021-00136-5'],
  rad2:    ['NASA/JPL: Strahlung auf dem Flug zum Mars', 'https://www.jpl.nasa.gov/news/data-from-nasa-rovers-voyage-to-mars-aids-planning/'],
  earthrad:['Kanadische Atomaufsicht: natürliche Strahlung auf der Erde', 'https://www.cnsc-ccsn.gc.ca/eng/resources/fact-sheets/natural-background-radiation/'],
  iss:     ['NASA: 98 % des Wassers auf der Raumstation wiedergewonnen', 'https://www.nasa.gov/missions/station/iss-research/nasa-achieves-water-recovery-milestone-on-international-space-station'],
  needs:   ['NASA: Was ein Mensch im All pro Tag braucht', 'https://ntrs.nasa.gov/api/citations/20190027563/downloads/20190027563.pdf'],
  chapea:  ['NASA: CHAPEA, ein Jahr im gedruckten Mars-Haus', 'https://www.nasa.gov/?p=1061576'],
  soil:    ['MIT Technology Review: Essen aus Mars-Erde', 'https://www.technologyreview.com/2024/10/17/1105135/mars-farming-soil-food-humans-farming-agriculture/'],
  facts:   ['ESA: Fakten über den Mars', 'https://www.esa.int/Science_Exploration/Space_Science/Mars_Express/Facts_about_Mars'],
  comm:    ['NASA: Funkverzögerung und Funkpausen bei Mars-Flügen', 'https://ntrs.nasa.gov/api/citations/20220013418/downloads/ASCEND-Communication%20Delays%2C%20Disruptions%2C%20and%20Blackouts%20for%20Crewed%20Mars%20Missions.pdf'],
  dust:    ['NASA/JPL: Mars-Staub und die Gesundheit', 'https://www.jpl.nasa.gov/news/nasas-perseverance-offers-clues-to-protect-crews-from-mars-dust/'],
  babies:  ['National Geographic: Können Menschen auf dem Mars Babys bekommen?', 'https://www.nationalgeographic.com/science/article/can-humans-have-babies-on-mars-space-it-may-be-harder-than-you-think'],
  sr1:     ['NASA: Mit Atomantrieb zum Mars (SR-1 Freedom, Start Ende 2028)', 'https://www.nasa.gov/mission/space-reactor-1-freedom/'],
  esa28:   ['European Spaceflight: ESA-Rover Rosalind Franklin, Start frühestens Ende 2028', 'https://europeanspaceflight.com/esas-mars-rover-to-launch-aboard-spacex-falcon-heavy-in-2028/'],
  spacex:  ['SpaceNexus: Was SpaceX über den Mars angekündigt hat', 'https://spacenexus.us/promises/starship-mars']
};

const STATUS = {
  gibt: ['Gibt es schon', '#3fbf6f'],
  test: ['Wird gerade getestet', '#4aa8ff'],
  plan: ['Ist geplant', '#f0b23a'],
  idee: ['Idee der Forscher', '#c98cff'],
  offen:['Noch ungelöst', '#ff6b5a']
};

const STAGES = [
  { short:'Heute', year:'2026', title:'Heute: Niemand ist da',
    text:'Noch nie war ein Mensch auf dem Mars. Bisher sind nur Roboter und Satelliten dort. Vor dir liegt ein echter Ort: ein Gletscher unter Staub und Schutt, mitten in den Protonilus-Mensae-Bergen.' },
  { short:'Roboter', year:'frühestens in den 2030ern', title:'Zuerst kommen die Roboter',
    text:'Bevor Menschen losfliegen, müssen Frachtschiffe Strom, Maschinen und Vorräte bringen. Roboter bauen alles auf und machen schon Treibstoff und Sauerstoff.' },
  { short:'Erste Crew', year:'vielleicht in den 2040ern', title:'Die ersten Menschen',
    text:'Eine kleine Gruppe landet, vielleicht 4 bis 6 Personen. Sie bleiben etwa anderthalb Jahre, weil man erst dann wieder gut zurückfliegen kann.' },
  { short:'Basis', year:'vielleicht um 2060', title:'Die Forschungsbasis wächst',
    text:'Jetzt wird mit Mars-Erde gebaut. Gewächshäuser liefern frisches Essen, eine Werkstatt macht Ersatzteile. Dutzende Menschen leben und forschen hier.' },
  { short:'Stadt', year:'um 2100 oder viel später', title:'Die Mars-Stadt',
    text:'So könnte es aussehen, wenn Menschen wirklich auf dem Mars leben: Häuser mit dicken Wänden, Gänge dazwischen, Felder unter Glas und ein Dorfplatz unter der Erde. Ob und wann das kommt, weiss heute niemand.' }
];

// 0 = missing, 1 = partly, 2 = solved
const NEEDS = [
  ['strom','Strom',      [0,2,2,2,2]], ['luft','Luft',       [0,1,2,2,2]], ['wasser','Wasser',  [0,1,2,2,2]],
  ['essen','Essen',      [0,0,1,2,2]], ['wohnen','Wohnen',   [0,0,2,2,2]], ['strahlung','Strahlenschutz',[0,0,1,2,2]],
  ['bauen','Selber bauen',[0,0,0,1,2]], ['funk','Funk',      [1,2,2,2,2]], ['reise','Reise',    [1,1,2,2,2]]
];

const OBJECTS = {
ship: { name:'Raumschiff', sub:'So kommen Menschen und Fracht an', status:'test', inside:'Aufschneiden',
  why:'Alles, was es auf dem Mars nicht gibt, muss von der Erde kommen: Menschen, Maschinen, Medizin und am Anfang auch das Essen.',
  how:'Das Schiff im Bild ist nach dem Vorbild von SpaceX Starship gebaut: etwa 50 Meter hoch und 9 Meter dick. Der Hitzeschild auf einer Seite schützt beim Eintauchen in die Mars-Luft. Zum Landen bremsen die Triebwerke.',
  wow:'Der Flug dauert etwa 6 bis 9 Monate. Losfliegen kann man nur etwa alle 26 Monate, wenn Erde und Mars günstig stehen.',
  real:'Starship macht Testflüge von der Erde aus. Auf dem Mars ist es noch nie gewesen.',
  open:'So etwas Schweres ist noch nie auf dem Mars gelandet. Und das Schiff muss im All nachgetankt werden, bevor es losfliegen kann.',
  src:['spacex','water','fuel'],
  parts:{ nase:['Spitze','Hier sitzen kleine Tanks mit Treibstoff für die Landung.'], cockpit:['Cockpit','Von hier überwacht die Crew den Flug. Gesteuert wird vor allem per Computer.'], leben:['Küche und Wohnraum','Essen, reden, Pflanzen pflegen. Monatelang ist das Schiff ihr Zuhause.'], schlafen:['Schlafkojen','Kleine Kabinen mit Schlafsäcken. Im All schwebt man sonst im Schlaf davon.'], fracht:['Frachtdeck','Kisten mit Geräten, Essen und Ersatzteilen.'], methan:['Methan-Tank','Methan ist der Brennstoff. Man kann ihn auch auf dem Mars herstellen.'], lox:['Sauerstoff-Tank','Flüssiger Sauerstoff, sehr kalt. Ohne ihn kann Methan nicht brennen.'], engines:['Triebwerke','Sie bremsen das Schiff vor der Landung und starten es später wieder.'], schild:['Hitzeschild','Tausende Kacheln. Sie halten die Hitze beim Bremsen in der Luft aus.'], beine:['Landebeine','Damit das Schiff auf unebenem Boden sicher steht.'] } },
habitat: { name:'Aufblasbares Wohnmodul', sub:'Das erste Zuhause', status:'test', inside:'Aufschneiden',
  why:'Draussen kann niemand ohne Anzug leben: Die Luft ist viel zu dünn, sie besteht fast nur aus Kohlendioxid, und es ist im Schnitt eiskalt. Drinnen braucht es Luft, Wärme und Druck wie auf der Erde.',
  how:'Das Modul wird klein zusammengefaltet geliefert und dann aufgepumpt. Die Wand hat viele starke Stofflagen. Wassertanks helfen, Strahlung abzuhalten.',
  wow:'Ein kleines Loch darf nicht zur Katastrophe werden. Darum gibt es Luftschleusen, Flicken und getrennte Räume.',
  real:'Aufblasbare Module wurden schon im All getestet, eines hängt seit 2016 an der Raumstation. In Houston haben Freiwillige über ein Jahr in einem Mars-Haus zur Probe gelebt.',
  open:'Wie lange hält der Stoff Staub, Kälte und Strahlung aus?',
  src:['chapea','facts','iss'],
  parts:{ schlafen:['Schlafen','Stockbetten mit Trennwänden. Ein bisschen Privatsphäre ist wichtig, wenn man jahrelang zusammenlebt.'], kueche:['Küche und Tisch','Gemeinsam essen hält die Gruppe zusammen.'], steuer:['Kommandostand','Bildschirme für Luft, Strom, Wetter und Funk.'], sport:['Laufband','Wegen der schwachen Schwerkraft werden Muskeln und Knochen schwach. Darum muss man jeden Tag trainieren.'], bad:['Dusche und WC','Fast jeder Tropfen Wasser wird gereinigt und wieder benutzt.'], labor:['Labor','Hier werden Steine, Eis und Proben untersucht. Auch die Frage: Gab es früher Leben auf dem Mars?'], wasser:['Wassertanks','Trinkwasser und gleichzeitig ein Schutzschild gegen Strahlung.'], luft:['Lebenserhaltung','Filtert Kohlendioxid aus der Luft und gibt Sauerstoff dazu.'], schleuse:['Luftschleuse','Zwei Türen hintereinander. Erst wird die Luft abgepumpt, dann geht die Aussentür auf.'], wand:['Wand','Viele Schichten Stoff: luftdicht, reissfest und isolierend.'] } },
reactor: { name:'Kleiner Kernreaktor', sub:'Strom, auch bei Staubsturm', status:'test', inside:'Aufschneiden',
  why:'Ohne Strom gibt es keine Luft, keine Wärme und kein Wasser. Staubstürme auf dem Mars können wochenlang die Sonne verdunkeln. Ein Reaktor läuft trotzdem weiter.',
  how:'Im Kern werden Uran-Atome gespalten. Dabei entsteht Wärme. Rohre leiten sie zu kleinen Motoren, die Strom machen. Die grossen weissen Flächen geben die übrige Wärme ab.',
  wow:'Die NASA hat Kernkraft als wichtigste Stromquelle für Menschen auf dem Mars ausgewählt. Er steht weit weg von den Häusern, wegen der Strahlung.',
  real:'2018 wurde ein kleiner Weltraum-Reaktor namens Kilopower auf der Erde erfolgreich getestet. Die NASA will bis 2030 einen Reaktor auf den Mond bringen.',
  open:'Ein Reaktor dieser Art hat noch nie auf einem anderen Planeten gearbeitet.',
  src:['power','power2'],
  parts:{ kern:['Uran-Kern','Nur so gross wie eine Küchenrolle bis ein Eimer, aber voller Energie.'], reflektor:['Reflektor','Wirft Teilchen zurück in den Kern, damit die Reaktion weiterläuft.'], schild:['Schutzschild','Hält Strahlung nach oben ab.'], motor:['Stirling-Motoren','Heiss auf der einen Seite, kalt auf der anderen: Ein Kolben bewegt sich und macht Strom.'], rohre:['Wärmerohre','Sie transportieren die Hitze ohne Pumpe.'], radiator:['Kühlflächen','Ohne sie würde alles überhitzen.'], kabel:['Kabel','Führt den Strom zur Basis, oft mehrere hundert Meter weit.'] } },
solar: { name:'Sonnenfächer', sub:'Strom aus Sonnenlicht', status:'gibt', inside:'Teile ansehen',
  why:'Als zweite Stromquelle neben dem Reaktor. Zwei verschiedene Quellen sind sicherer als eine.',
  how:'Die Platte klappt sich wie ein Fächer auf. Solarzellen verwandeln Licht in Strom. Ein Akku speichert etwas davon für die Nacht.',
  wow:'Auf dem Mars kommt weniger als halb so viel Sonnenlicht an wie bei der Erde. Und Staub auf den Zellen klaut noch mehr.',
  real:'Solche Fächer haben die NASA-Sonden Phoenix und InSight auf dem Mars benutzt. InSight ging am Ende der Strom aus, weil zu viel Staub auf den Zellen lag.',
  open:'Wie putzt man Tausende Quadratmeter Solarzellen?', src:['power2','power'],
  parts:{ zellen:['Solarzellen','Dünne Zellen, die aus Licht Strom machen.'], nabe:['Nabe','Hier laufen alle Fächerteile zusammen.'], mast:['Mast','Hebt die Platte hoch, weg vom Staub am Boden.'], box:['Akku und Elektronik','Speichert Strom und verteilt ihn.'], fuss:['Füsse','Halten den Mast auch bei Wind fest. Der Mars-Wind hat aber wenig Kraft, weil die Luft so dünn ist.'] } },
drill: { name:'Wasserwerk im Eis', sub:'Trinkwasser aus dem Gletscher', status:'test', inside:'Aufschneiden',
  why:'Wasser ist das Wichtigste überhaupt: zum Trinken, für Pflanzen, für Sauerstoff und für Raketentreibstoff. Alles von der Erde zu holen, wäre viel zu schwer.',
  how:'Ein Bohrer geht durch den Schutt bis ins Eis. Dann wird warmes Wasser hinuntergepumpt. Es schmilzt eine Höhle ins Eis, und eine Pumpe holt das Wasser nach oben.',
  wow:'Die Gletscher in dieser Gegend bestehen nach Radar-Messungen zu mehr als 80 % aus Wassereis, versteckt unter Staub und Steinen.',
  real:'Genau so holen Forschungsstationen in der Antarktis Wasser aus dem Eis. Für den Mars wird die Technik gerade entwickelt.',
  open:'Wie dick ist der Schutt über dem Eis genau? Das weiss man erst, wenn jemand bohrt.', src:['lda','water','redwater'],
  parts:{ turm:['Bohrturm','Führt das Bohrrohr gerade nach unten.'], schutt:['Schutt und Staub','Diese Decke schützt das Eis. Ohne sie würde es verdunsten.'], eis:['Wassereis','Gefrorenes Wasser, vielleicht seit Millionen Jahren.'], rohre:['Zwei Rohre','Eines bringt Wärme hinunter, eines holt Wasser hinauf.'], heizung:['Heizung','Hält das Wasser unten flüssig.'], wasser:['Wasserhöhle','Sie wird mit der Zeit immer grösser.'], tanks:['Tanks','Das Wasser wird gesammelt und gereinigt.'], schlauch:['Leitung zur Basis','Gut isoliert, sonst friert alles ein.'] } },
fuel: { name:'Treibstoff- und Luftfabrik', sub:'Aus Mars-Luft und Wasser', status:'test', inside:'Teile ansehen',
  why:'Für den Rückflug braucht es viele Tonnen Treibstoff. Ihn auf dem Mars herzustellen, spart riesige Transporte. Die Fabrik liefert auch Sauerstoff zum Atmen.',
  how:'Die Mars-Luft ist fast nur Kohlendioxid. Strom spaltet Wasser in Wasserstoff und Sauerstoff. Aus Wasserstoff und Kohlendioxid entsteht Methan.',
  wow:'Schon ein kleines Rückflug-Schiff braucht rund 30 Tonnen Treibstoff. Dafür müsste so eine Anlage etwa 480 Tage lang Tag und Nacht arbeiten.',
  real:'Das kleine Gerät MOXIE auf dem Rover Perseverance hat auf dem Mars wirklich Sauerstoff gemacht: insgesamt 122 Gramm. So viel atmet ein kleiner Hund in 10 Stunden.',
  open:'Eine richtige Fabrik muss hundertfach grösser sein und jahrelang ohne Reparatur laufen.', src:['moxie','fuel'],
  parts:{ ansaugen:['Luft ansaugen','Ventilatoren saugen die dünne Mars-Luft an. Filter halten den Staub zurück.'], spaltung:['Wasser spalten','Strom trennt Wasser in Wasserstoff und Sauerstoff. Das heisst Elektrolyse.'], sabatier:['Methan-Reaktor','Hier wird aus Kohlendioxid und Wasserstoff Methan und Wasser.'], sauerstoff:['Sauerstoff-Tank','Sehr kalt und flüssig braucht er wenig Platz.'], methan:['Methan-Tank','Der Treibstoff für den Heimflug.'], steuer:['Steuerung','Der Computer läuft allein, Funk von der Erde wäre zu langsam.'], leitung:['Leitungen','Verbinden alle Teile.'] } },
rover: { name:'Druck-Rover', sub:'Wohnmobil für den Mars', status:'plan', inside:'Aufschneiden',
  why:'Zum Forschen muss man weit herumkommen. Im Rover ist Luft wie in der Basis, man braucht drinnen keinen Anzug.',
  how:'Sechs Räder, grosse Akkus, Betten und eine kleine Küche. Die Raumanzüge hängen aussen am Heck. Man schlüpft von innen hinein, so bleibt der Staub draussen.',
  wow:'Mit so einem Rover könnte eine Zweier-Gruppe mehrere Tage unterwegs sein.',
  real:'Japan plant zusammen mit Toyota einen Druck-Rover für den Mond. Auf dem Mars fahren heute nur unbemannte Rover.',
  open:'Was, wenn er weit draussen stecken bleibt? Dann muss ein zweiter Rover helfen können.', src:['dust','facts'],
  parts:{ cockpit:['Fahrersitz','Mit grossem Fenster und Bildschirmen.'], betten:['Betten','Zum Übernachten auf langen Ausflügen.'], kueche:['Küche und Geräte','Essen aufwärmen, Proben ablegen.'], tanks:['Tanks und Akkus','Wasser, Sauerstoff und Strom für unterwegs.'], raeder:['Räder','Breit und mit Stollen, damit sie im Sand nicht versinken.'], arm:['Greifarm','Sammelt Steine ein, ohne dass jemand aussteigt.'], huelle:['Druckhülle','Hält die Luft drinnen.'] } },
suit: { name:'Raumanzug', sub:'Ein Raumschiff zum Anziehen', status:'idee', inside:'Teile ansehen',
  why:'Ohne Anzug hätte man draussen nur wenige Sekunden bei Bewusstsein. Der Anzug gibt Luft, Druck und Wärme.',
  how:'Viele Schichten halten den Druck und schützen vor Kälte und Staub. Der Rucksack gibt Sauerstoff und entfernt das ausgeatmete Kohlendioxid.',
  wow:'Der Mars-Staub ist extrem fein, klebt überall und enthält giftige Salze. Er darf nicht in die Lunge und nicht ins Wohnhaus.',
  real:'Für Mondspaziergänge werden gerade neue Anzüge gebaut. Ein fertiger Mars-Anzug existiert noch nicht.',
  open:'Er muss leicht, beweglich und jahrelang zu flicken sein. Das ist sehr schwierig.', src:['dust','facts'],
  parts:{ visier:['Goldenes Visier','Eine hauchdünne Goldschicht schützt die Augen vor grellem Licht.'], lampe:['Helmlampen','Für Höhlen, Schatten und die Nacht.'], rucksack:['Lebensrucksack','Sauerstoff, Filter, Kühlung, Akku und Funk.'], steuerung:['Brustkasten','Zeigt, wie viel Luft und Strom noch da sind.'], schlauch:['Schläuche','Blau und rot: Luft und Kühlwasser.'], handschuh:['Handschuhe','Das Schwierigste am Anzug: dicht, warm und trotzdem feinfühlig.'], gelenk:['Gelenke','Spezielle Ringe, damit man sich bücken und knien kann.'], stiefel:['Stiefel','Robust gegen spitze Steine.'] } },
greenhouse: { name:'Gewächshaus', sub:'Frisches Essen auf dem Mars', status:'idee', inside:'Aufschneiden',
  why:'Für viele Menschen kann man nicht ewig Essen von der Erde bringen. Pflanzen geben Essen und Sauerstoff und tun auch der Seele gut.',
  how:'Salat, Tomaten und Kartoffeln wachsen in Regalen. Rosa Lampen geben genau das Licht, das Pflanzen am besten nutzen. Ihre Wurzeln bekommen Wasser mit Nährstoffen.',
  wow:'Mars-Erde enthält Perchlorate, das sind giftige Salze. Man muss sie auswaschen oder von Bakterien fressen lassen, bevor man darin pflanzen kann.',
  real:'Auf der Raumstation wachsen schon Salat und Chili, und Astronauten haben davon gegessen.',
  open:'Ein durchsichtiges Dach schützt schlecht vor Strahlung. Vielleicht liegen die Felder später unter der Erde, nur mit Lampen.', src:['soil','needs'],
  parts:{ licht:['Pflanzenlampen','Rotes und blaues Licht zusammen sieht rosa aus.'], pflanzen:['Gemüse','Tomaten, Salat, Kräuter und vieles mehr.'], regale:['Etagen','Übereinander passt viel mehr auf wenig Platz.'], leitung:['Wasserleitung','Gibt genau so viel Wasser, wie nötig ist.'], tanks:['Wassertanks','Speichern Wasser und Nährstoffe.'], schleuse:['Tür','Damit die Luft drinnen bleibt.'], folie:['Durchsichtige Hülle','Stabile Folie über Metallbögen.'] } },
house: { name:'Haus aus dem 3D-Drucker', sub:'Dicke Wände aus Mars-Erde', status:'test', inside:'Aufschneiden',
  why:'Der Mars hat kein Magnetfeld wie die Erde und nur ganz dünne Luft. Strahlung aus dem All kommt fast ungebremst an. Dicke Wände aus Erde schützen davor.',
  how:'Ein Roboter legt Schicht auf Schicht, wie beim 3D-Drucker zu Hause, nur riesig. Innen steht ein luftdichtes Haus, denn die gedruckte Wand allein hält keine Luft.',
  wow:'Das Baumaterial liegt überall herum. Man muss nur den Drucker mitbringen.',
  real:'Das Mars-Testhaus der NASA in Houston wurde mit einem 3D-Drucker gebaut. Dort lebten schon zwei Gruppen je etwa ein Jahr zur Probe.',
  open:'Wie bindet man echte Mars-Erde so fest, dass die Wand Jahrzehnte hält?', src:['chapea','rad'],
  parts:{ wand:['Dicke Wand','Mehr als ein Meter Material zwischen dir und dem Weltall.'], essen:['Esstisch','Der Mittelpunkt des Hauses.'], garten:['Zimmergarten','Grün beruhigt, wenn draussen alles rotbraun ist.'], bett:['Schlafplätze','Oben im zweiten Stock.'], dach:['Dachfenster','Klein, damit wenig Strahlung hereinkommt.'], arbeit:['Arbeitsplatz','Forschen, lernen, Nachrichten an die Familie schicken.'], leiter:['Leiter','Mit wenig Schwerkraft klettert es sich leicht.'] } },
printer: { name:'Druck-Roboter', sub:'Er baut die Häuser', status:'test', inside:'Teile ansehen',
  why:'Menschen im Raumanzug sind draussen langsam. Roboter können bauen, bevor jemand einzieht.',
  how:'Ein langer Arm mit Düse drückt eine zähe Masse aus Mars-Erde und Bindemittel heraus, Ring um Ring.', wow:'Weil man auf dem Mars nur 38 % wiegt, drückt auf die unteren Schichten viel weniger Gewicht.',
  real:'Auf der Erde werden schon Häuser gedruckt. Die NASA hat Wettbewerbe für gedruckte Mars-Häuser gemacht.',
  open:'Kälte, Staub und dünne Luft lassen die Masse anders trocknen als auf der Erde.', src:['chapea','facts'],
  parts:{ arm:['Arm','Mit Gelenken wie ein menschlicher Arm, nur viel länger.'], duese:['Düse','Hier kommt die Baumasse heraus.'], wand:['Wand im Bau','Jede Linie ist eine Schicht.'], silo:['Vorratstrichter','Gesiebte Mars-Erde mit Bindemittel.'], fahrwerk:['Fahrwerk','Nach einem Haus fährt er zum nächsten.'] } },
digger: { name:'Grab-Roboter', sub:'Er holt das Baumaterial', status:'test', inside:'Teile ansehen',
  why:'Für Häuser, Landeplätze und Wasser muss viel Erde bewegt werden.',
  how:'Zwei Schaufeltrommeln drehen sich gegeneinander. So kann der leichte Roboter graben, ohne wegzurutschen.',
  wow:'Bei schwacher Schwerkraft hat ein Bagger wenig Gewicht zum Dagegendrücken. Der Trick mit zwei Trommeln löst das.',
  real:'Die NASA testet einen solchen Grabroboter namens RASSOR.', open:'Die feinen Staubkörner kriechen in jedes Gelenk.', src:['dust','facts'],
  parts:{ trommel:['Schaufeltrommel','Schaufelt und trägt das Material zugleich.'], arm:['Schwenkarm','Hebt und senkt die Trommel.'], kamera:['Kamera-Augen','Zwei Kameras, damit er Entfernungen erkennt.'], rad:['Räder','Mit Profil für losen Sand.'], akku:['Akku','Zum Laden fährt er selbst zur Basis.'] } },
antenna: { name:'Funkstation', sub:'Die Verbindung zur Erde', status:'gibt', inside:'Teile ansehen',
  why:'Nachrichten, Videos, Wetterdaten und Hilfe von Fachleuten kommen per Funk.',
  how:'Die grosse Schüssel sendet zu Satelliten um den Mars, und diese senden weiter zur Erde. Der Mast verbindet Anzüge und Rover in der Nähe.',
  wow:'Ein Funkspruch braucht je nach Stellung der Planeten etwa 3 bis 22 Minuten, nur für eine Richtung. Telefonieren geht nicht.',
  real:'Die Rover auf dem Mars funken heute schon über Satelliten nach Hause.',
  open:'Etwa alle 26 Monate steht die Sonne im Weg. Dann ist rund zwei Wochen lang fast Funkstille.', src:['comm'],
  parts:{ schuessel:['Schüssel','Bündelt das Signal in eine Richtung.'], empfaenger:['Sender und Empfänger','Sitzt im Brennpunkt der Schüssel.'], funkmast:['Nahfunk-Mast','Wie ein Handymast für die Basis.'], technik:['Technik-Kiste','Verstärker und Computer.'] } },
workshop: { name:'Werkstatt und Fabrik', sub:'Ersatzteile selber machen', status:'idee', inside:'Aufschneiden',
  why:'Der Laden um die Ecke ist viele Monate entfernt. Was kaputtgeht, muss man selber reparieren oder neu machen.',
  how:'Aus Mars-Erde kann man Ziegel brennen und vielleicht Glas und Eisen gewinnen. Maschinen drucken und fräsen Ersatzteile.',
  wow:'Der Mars ist rot, weil sein Staub Eisenoxid enthält. Das ist so etwas wie Rost, und darin steckt Eisen.',
  real:'3D-Drucker arbeiten schon auf der Raumstation.', open:'Elektronik und Medikamente selber herzustellen, ist viel schwerer als Ziegel.', src:['facts','needs'],
  parts:{ ofen:['Schmelzofen','Sehr heiss. Braucht viel Strom.'], metall:['Glühendes Metall','Wird zu Stangen und Teilen.'], maschinen:['Maschinen','3D-Drucker und Fräsen.'], ziegel:['Ziegel','Gebrannt aus Mars-Erde.'], erde:['Rohstoff','Der Grab-Roboter liefert Nachschub.'], stahl:['Stangen','Für Gestelle und Bögen.'], kamin:['Abluft','Wärme wird weiterverwendet, um Häuser zu heizen.'], kran:['Kranbahn','Hebt schwere Teile.'] } },
pad: { name:'Landeplatz', sub:'Weit weg von den Häusern', status:'idee', inside:'Teile ansehen',
  why:'Triebwerke wirbeln Steine mit grosser Wucht auf. Ein fester Boden und ein Wall schützen die Basis.',
  how:'Der Boden wird geebnet und durch Hitze oder Bindemittel fest gemacht. Rundherum liegt ein hoher Erdwall.',
  wow:'Die Landeplätze liegen Hunderte Meter von den Häusern entfernt.',
  real:'Forscher testen mit Nachbau-Erde, wie man solche Plätze bauen kann.', open:'Wie fest muss der Boden sein, damit er ein 50-Meter-Schiff trägt?', src:['water','dust'],
  parts:{ flaeche:['Feste Fläche','Glatt und hart, damit nichts wegfliegt.'], ringe:['Markierungen','Helfen den Kameras beim Zielen.'], wall:['Schutzwall','Fängt fliegende Steine ab.'], lichter:['Lichter','Zeigen den Platz auch bei Staub.'] } },
dome: { name:'Dorfplatz unter der Erde', sub:'Das Herz der Stadt', status:'idee', inside:'Aufschneiden',
  why:'Menschen brauchen Platz zum Treffen, für Schule, Sport, Markt und Bäume. Nicht nur enge Kammern.',
  how:'Eine grosse Halle mit Druckluft, bedeckt mit meterdick Erde. Oben sitzt nur ein kleines Fenster. Wohnungen liegen rund um den Platz.',
  wow:'Riesige Glaskuppeln wie in Filmen sind keine gute Idee: Glas hält die Strahlung schlecht ab, und der Luftdruck drinnen will die Kuppel wegsprengen.',
  real:'Noch nirgends gebaut. Es ist eine Idee, wie eine Stadt aussehen könnte.',
  open:'Können Kinder auf dem Mars gesund aufwachsen? Das weiss noch niemand.', src:['babies','rad'],
  parts:{ erde:['Erdschicht','Der Schutz gegen Strahlung und Kälte.'], kuppel:['Fenster nach oben','Ein Stück Himmel für alle.'], balkon:['Wohn-Galerien','Wohnungen und Wege auf mehreren Stockwerken.'], baum:['Bäume','Mit Lampen gezogen.'], teich:['Teich','Wasserspeicher und schöner Platz in einem.'], markt:['Markt','Essen aus den Gewächshäusern.'], wohnungen:['Wohnungen','Mit Fenstern zum Platz.'] } }
};

// which object a hotspot in the settlement opens
const HOT = { ship:'ship', habitat:'habitat', reactor:'reactor', solar:'solar', drill:'drill', fuel:'fuel', antenna:'antenna', rover:'rover',
  digger:'digger', suit:'suit', house:'house', greenhouse:'greenhouse', printer:'printer', pad:'pad', workshop:'workshop', dome:'dome' };

const TOPICS = [
 { id:'mars', name:'Der Mars', html:`
   <p>Der Mars ist etwa halb so breit wie die Erde. Ein Tag dauert dort fast gleich lang: 24 Stunden und 37 Minuten. Ein Jahr dauert 687 Erdentage.</p>
   <div class="nums"><div><b>38 %</b>Schwerkraft im Vergleich zur Erde</div><div><b>unter 1 %</b>so dick ist die Luft</div><div><b>95 %</b>der Luft sind Kohlendioxid</div><div><b>−55 °C</b>ist es im Durchschnitt</div></div>
   <p>Der Ort in diesen Bildern heisst <b>Protonilus Mensae</b>. Forscher haben dort Gletscher gefunden, die unter Schutt versteckt sind. Solche Gegenden sind interessant zum Landen, weil es Wasser gibt. Ob wirklich einmal jemand genau hier baut, ist offen.</p>`, src:['facts','lda','water'] },
 { id:'reise', name:'Die Reise', html:`
   <p>Erde und Mars kreisen verschieden schnell um die Sonne. Nur etwa alle <b>26 Monate</b> stehen sie so, dass ein Flug gut klappt. Probiere es aus: Warte auf das Startfenster und schicke das Schiff los.</p>
   <div class="widget" data-w="orbit"></div>
   <img class="wide" src="img/landung.webp" alt="Ein Raumschiff landet mit feuernden Triebwerken auf dem Mars">
   <p>Die Landung ist der gefährlichste Teil. Die Luft ist zu dünn, um mit Fallschirmen so ein schweres Schiff zu bremsen. Darum muss es mit den Triebwerken bremsen.</p>`, src:['water','spacex','sr1'] },
 { id:'luft', name:'Luft und Wasser', html:`
   <p>Ein Mensch braucht jeden Tag etwa 0,9 kg Sauerstoff, rund 2,8 Liter zum Trinken und ungefähr 1,8 kg Essen. Stell ein, wie viele Leute wie lange bleiben:</p>
   <div class="widget" data-w="needs"></div>
   <p>Auf der Raumstation werden schon <b>98 %</b> des Wassers wieder gereinigt, sogar aus Urin und Schweiss. Auf dem Mars holt man neues Wasser aus dem Eis und macht daraus auch Sauerstoff.</p>`, src:['needs','iss','moxie','lda'] },
 { id:'essen', name:'Essen', html:`
   <p>Am Anfang kommt fast alles verpackt von der Erde. Später wachsen Salat, Gemüse, Kartoffeln und Algen auf dem Mars.</p>
   <p>Die Mars-Erde ist <b>kein Gartenboden</b>: Es gibt darin keine Würmer, keine Reste von Pflanzen und dafür giftige Salze, die Perchlorate. Darum wachsen die Pflanzen wohl zuerst in Wasser mit Nährstoffen.</p>
   <p>Kühe wird es lange nicht geben. Sie brauchen viel zu viel Platz, Futter und Luft.</p>`, src:['soil','needs'] },
 { id:'strom', name:'Strom', html:`
   <p>Strom macht alles möglich: Heizung, Luft, Wasser und Licht. Die NASA setzt vor allem auf kleine <b>Kernreaktoren</b>, weil Staubstürme die Sonne wochenlang verdecken können.</p>
   <p>Schon zwei Menschen auf einem kurzen Besuch brauchen mindestens 10 Kilowatt. Wenn auch Treibstoff hergestellt wird, sind es Hunderte.</p>`, src:['power','power2'] },
 { id:'strahlung', name:'Strahlung', html:`
   <p>Aus dem All kommen ständig winzige, sehr schnelle Teilchen. Die Erde schützt uns mit ihrem Magnetfeld und dicker Luft. Der Mars hat kaum Schutz. So viel Strahlung bekommt man <b>an einem Tag</b> ab (Millisievert):</p>
   <div class="bars"><div><span>Auf der Erde</span><i style="--v:.4%"></i><em>0,007</em></div><div><span>Draussen auf dem Mars</span><i style="--v:37%"></i><em>etwa 0,7</em></div><div><span>Im Raumschiff unterwegs</span><i style="--v:100%"></i><em>1,8</em></div></div>
   <p>Draussen auf dem Mars ist es ungefähr hundertmal so viel wie auf der Erde. Der Wert ändert sich mit der Sonnenaktivität, zwischen etwa 0,25 und 0,95. Darum wohnen die Menschen hinter dicken Wänden aus Mars-Erde und Wasser.</p>`, src:['rad','rad2','earthrad'] },
 { id:'koerper', name:'Dein Körper', html:`
   <p>Auf dem Mars zieht dich die Schwerkraft viel schwächer an. Stell dein Gewicht ein:</p>
   <div class="widget" data-w="weight"></div>
   <p>Klingt lustig, hat aber eine Kehrseite: Muskeln und Knochen werden schwach, wenn sie wenig tragen müssen. Ob Menschen dort gesund alt werden und ob Babys dort normal wachsen, <b>weiss noch niemand</b>.</p>`, src:['facts','babies'] },
 { id:'funk', name:'Funk nach Hause', html:`
   <p>Funkwellen sind so schnell wie Licht. Trotzdem dauert es, weil der Mars so weit weg ist. Schick eine Nachricht:</p>
   <div class="widget" data-w="radio"></div>
   <p>Ein Gespräch wie am Telefon geht nicht. Man schickt Sprachnachrichten und Videos, und die Crew muss viele Probleme allein lösen.</p>`, src:['comm'] },
 { id:'wann', name:'Wann passiert das?', html:`
   <p><b>Das weiss niemand genau.</b> Es gibt Pläne, aber noch keinen festen Termin für Menschen auf dem Mars.</p>
   <ul><li><b>Heute:</b> Roboter erforschen den Mars. Die NASA will Ende 2028 ein Schiff mit Atomantrieb und drei kleinen Helikoptern losschicken. Europas Rover Rosalind Franklin soll frühestens Ende 2028 starten.</li>
   <li><b>Elon Musk</b>, der Chef von SpaceX, träumt von einer Stadt auf dem Mars. Anfang 2026 sagte er: zuerst eine Stadt auf dem Mond, und in etwa 5 bis 7 Jahren mit dem Mars beginnen. Seine Termine haben sich schon oft verschoben.</li>
   <li><b>Viele Forscher</b> rechnen mit ersten Menschen frühestens in den 2030ern, eher später. Eine Stadt, die sich selbst versorgt, wäre noch viel weiter weg.</li></ul>
   <p>Vielleicht gehört jemand, der heute zur Schule geht, einmal zu den Menschen, die dort bauen.</p>`, src:['sr1','esa28','spacex','power'] }
];

const ABOUT = `<p><b>Echt:</b> Die Landschaft. Höhen und Muster stammen aus Messungen der NASA-Sonde Mars Reconnaissance Orbiter (Kameras HiRISE und CTX), aufbereitet vom US Geological Survey. Die Farbe wurde nachgefärbt, weil die Messbilder schwarz-weiss sind. Bilddaten: NASA/JPL-Caltech/University of Arizona, NASA/JPL/MSSS, USGS.</p>
<p><b>Nicht echt:</b> Alle Gebäude, Maschinen und Menschen. Das sind 3D-Computermodelle, so wie Forscher sie sich heute vorstellen. Kein einziges davon steht auf dem Mars.</p>
<p>Die Jahreszahlen sind Schätzungen. Stand: Dezember 2026.</p>`;
