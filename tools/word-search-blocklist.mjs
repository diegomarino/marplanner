/** Kid-safe and Spanish-only filters for `build-word-search-corpus.mjs --language es`.
 * Every entry is the accent-folded spelling. The audience is children 6-12 on a family kiosk.
 * The list was built by reading the 3000 most frequent folded Datamuse candidates.
 */
const set = (text) => new Set(text.split(/\s+/).filter(Boolean));

/** Profanity, sexual, drug/alcohol/tobacco, violent, frightening or other adult topics, insults. */
export const BLOCKED_ES = set(`
sexo sexual sexuales sexualidad violacion erotico porno amante desnudo embarazo aborto prostitucion
mierda joder culo cabron puta pene polla teta idiota estupido tonto loco loca locura feo gordo
alcohol cerveza vino bebidas beber borracho tabaco cigarro fumar droga drogas sustancia sustancias
marihuana cocaina heroina narcotrafico
violencia violento violenta muerte muerto muerta muertos muertas murio muere morir mortalidad
guerra guerras guerrero guerreros batalla soldado soldados ejercito militar militares armada armadas
armado armas arma bomba pistola fusil cuchillo navaja ataque ataques atacar asesinato asesino matar
mato mataron golpe golpes golpear herida heridas herido lesion lesiones tortura suicidio crimen
criminal delito ladron robo secuestro victima victimas terror terrorismo horror horrible
sangre odio rabia ira venganza cruel crueldad infierno diablo demonio tumba cadaver cementerio
carcel prision condena castigo exilio dictadura esclavo esclavitud verdugo horca
dolor dolores angustia ansiedad miedo temor amenaza amenazas peligro peligroso tragedia misera miseria
pobreza pobre pobres hambre
cancer enfermedad enfermo fiebre estres trastorno trastornos sindrome virus hospital cirugia
corrupcion policia policias juez jueces tribunal tribunales sentencia sentencias ejecucion fiscal fiscales
pecado pecados religion biblia iglesia iglesias cristo cristiano cristianos cristiana jesus jesucristo
dios dioses evangelio sacerdote sacerdotes obispo cardenal misa
mentira falso falsa culpa culpable verguenza viuda huir
espada espadas flecha bala balas disparo disparar escopeta rifle sable hacha machete veneno
penal penas sufrir sufrido espada
trafico intimidad intimo dosis bar virgen sacrificio lucha luchas luchar caliente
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
