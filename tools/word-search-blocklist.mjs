/** Word-search safety filters and Spanish-language curation for the corpus builder.
 * Spanish entries use the accent-folded spelling. The audience is children 6-12 on a family kiosk.
 * The list was built by reading the 3000 most frequent folded Datamuse candidates.
 */
const set = (text) => new Set(text.split(/\s+/).filter(Boolean));

/** Reviewed English exclusions: profanity/insults, slurs, sexual terms, drugs/alcohol
 * and graphic violence. Neutral civics, religion, family, health and history words stay.
 */
export const BLOCKED_EN = set(`
anal analingus anilingus anisette anorgasmia antiblack antigoyism anus beaner bemerded benis
bestiality bestialize bewhore blackamoor blackcock blackie blackmoor blacky bloodbath bloodfest
bloodlust bloodplay bloodsport blowjob bludgeoned blumpkin concubinal concubine condom dick dickache
dickhead dickhole dicksucker dickwad dildo dimwit dimwitted dink dipshit dipsomania dirtbag dirtbird
disablist disembowel dismember distillery emasculate embowel emboweling enculade feague fecal
fecally feck fecking feculence feculency feculent feederism fellate fellatio feminazi feticism
fetish fetishic fetishism fetishist fock footplay foreplay foreskin fornicate fornicated fornicator
fouter glans gloryhole grappa greaseball gringa gringo grog groid grool grundel grundle halfassed
halfwit halfwitted handjob harakiri harelipped harikari harikiri harlot harlotry harlots hasbian
hatefuck incest incestuous inebriant inebriate inebriated inebriety intoxicant jackass jackasses
jackhole jacksy jagoff jailbait jap japie jawboner jerko jerkoff jewboy jewing jobbie jobby jocko
joi jonesing joypop joypopper juggs jugulate jugulation juicehead junkhead junkie kaffir kafir kak
keister kike kinkier kinkiest kinkiness kinkster kinky kneegrow knobber knobbing knobhead kraut
krunk kvass labia labium ladyboy lascious lascivious latakia laudanum lubricious lubricity lubricous
lupanar lupanarian lustful lustfully lusting lustious lustsome lustuous mead meadery melomel merkin
merotic mescal mesorchium meth metheglin methhead mexicunt mezcal necromania necrophile needledick
neger negress negroid negroni negrophile nobber nogger noods nookie nooky nork opiate orchotomy
ordure ordurous orgasm orgasmed orgasmic orgiast orgiastic orgy overlusty oversexed ponyplay porn
porngrind porniness porno pornocracy pornology pornstache porntoon porny postfuck poteen pothead
potulent qat quaalude quadroon quarteroon quean queane queef queerbait queint quickie quicky quim
quintroon quiteron rectum retard retarded saala salacious salacity sambo sambuca sancerre sandnigger
sangria sanies sanious satyriasis sauterne solera temulent tenga tobacco toddy tokay toke torchecul
tosser tossicated tosspot tosticated unbirthing undersexed unigenital vag vagina vaginal vaginality
vaginant vaginate vaginismus vaginoid vagitarian vajayjay vajazzling vasotomy venery vibrator vin
vinage vino vinous virgin virginal virginity viscerate vivisector wackjob wacko wang wanger wank
wanka wanker wankette wankhead wankstain wankster wanky wargasm wigga wigger willy wine wineglass
winer winesop wino wiseass xanax xanny xtasy xtc xxx xxxx xxxxx xylazine yaba yabbo yabos yaoi
yarbles yellowskin yid yif yiff yohimbe yohimbine yoni yonic youngcel yquem zaddy zambo zaza zentai
zigeuner zina zinfandel zipperhead zob zog zol zolpidem zonked zooerastia zooerasty zoolagnia
zoophile zoophilia zoophilic zoophilism zoosadism zoosexual zoosperm zooted zythum
`);

/** Spanish exclusions follow the same narrow policy; ordinary illness, death,
 * government, religion and family vocabulary is not an adult-content category.
 */
export const BLOCKED_ES = set(`
sexo sexual sexuales sexualidad violacion erotico porno desnudo prostitucion
mierda joder culo cabron puta pene polla teta idiota estupido tonto
alcohol cerveza vino borracho tabaco cigarro fumar droga drogas
marihuana cocaina heroina narcotrafico
tortura
bar virgen
`);

/** Obvious non-Spanish tokens: English words and fragments, Latin, abbreviations, web junk. */
export const NOT_SPANISH_ES = set(`
the for with from that new university non des art cit etc web fax clic ibid journal cion
american americano americanos jack john james robert george henry william thomas michael peter
charles paul richard lord journal xix xxi xii etcetera unam pib sento
`);

/** Given names, surnames, places, nationalities-as-names and other proper nouns. */
export const PROPER_NOUNS_ES = set(`
carlos luis juan jose maria antonio francisco pedro manuel garcia miguel santiago fernando lopez
pablo gonzalez jorge perez martin martinez rodriguez fernandez david felipe diego sanchez angel
rafael ana ramon andres eduardo alberto vicente alejandro javier ricardo ignacio roberto mario
gabriel agustin daniel teresa isabel carmen marcos moreno ruiz gomez castro hernandez victoria
guillermo cesar joaquin jaime victor nicolas gutierrez cervantes jimenez lucas laura juana lorenzo
elena sebastian arturo emilio hugo rodrigo raul marta federico gonzalo vargas sancho herrera
ernesto mariano felix samuel gregorio bernardo alex gustavo sergio silva molina simon rosario
cristobal ortega romero ramirez margarita mercedes pilar julia eva sara hector guadalupe borges
bolivar mendoza juarez ortiz medina rivera montes lopez quijote santa san santo santos don fray
mexico mexicana mexicano mexicanos argentina argentino chile peru cuba cubana cubano brasil bogota
caracas londres paris roma york washington california israel china guatemala habana ecuador
venezuela bolivia europa europea europeo europeos america africa asia francia italia alemania
inglaterra espana barcelona sevilla valencia granada castilla cordoba lima nicaragua paraguay
uruguay panama portugal rusia egipto japon berlin jerusalen montevideo veracruz chiapas puebla
navarra aragon toledo zaragoza salamanca valladolid andalucia andes caribe angeles
frances franceses ingles ingleses italiano aleman alemanes romano romanos griego griegos arabe
judio judios vasco latina latin occidente oriente salvador
`);

/** Function words (articles, prepositions, pronouns, conjunctions, fillers): poor puzzle words. */
export const FUNCTION_WORDS_ES = set(`
que los las por con una para mas sus pero sobre sin este cuando esta ser todo son muy asi hasta nos
porque ella todos hay donde otros uno tanto han tan otra aunque hacia sino antes dijo esto algo
pues les tal tres mucho otras todas cual estas sea aqui ademas segun algunos misma quien unos
luego ante ello bajo casi eran fue sus mis tus cuya cuyo cuyas cuyos tras entre desde del
nada estos ellos aquel aquella aquello aquellos aquellas estan estoy estar era esto ese esa eso
esos esas usted ustedes vosotros nosotros nuestro nuestra nuestros nuestras vuestro vuestra
alguna algun ninguno ninguna ningun cada cuanto cuantos cuantas cuanta pese mio mia mios mias
suyo suya suyos suyas tuyo tuya alla ahi aca alli tampoco tambien siempre nunca jamas apenas
aun todavia mientras durante contra hacia segun salvo excepto mediante sido sera seran seria
serian fui fueron soy eres somos sois habia habian haya hayan hubo hubiera hubiese habra
`);
