// Words by meaning, for challenges such as "Spell an animal". Everything here
// is spelled as in data/words.txt: a word that is not there can never be played.

/** 'elk+ox fly' is elk, elks, ox and fly: a plus means the plural counts too. */
const words = (text) => new Set(text.match(/[a-z]+\+?/g).flatMap((word) => {
  if (!word.endsWith('+')) return word;
  const one = word.slice(0, -1);
  if (/[^aeiou]y$/.test(one)) return [one, one.slice(0, -1) + 'ies'];
  if (/.man$/.test(one)) return [one, one.slice(0, -2) + 'en'];
  return [one, one + (/(s|x|z|ch|sh)$/.test(one) ? 'es' : 's')];
}));

/** What a challenge can ask for by meaning. `ask` is for one of them, and `many` for more. */
export const TOPICS = {
  animal: {
    ask: 'Spell an animal',
    many: 'animals',
    words: words(`
alligator+amebas amoeba+amoebae amphibian+anchovy+animal+ant+anteater+antelope+ape+armadillo+asp+baboon+badger+
barnacle+bass+bat+beagle+bear+beast+beaver+bedbug+bee+beetle+biped+bird+birdie+bison+blackbird+bloodhound+
blowfish bluebird+boa+boar+bobcat+bovine+boxer+bronco+buck+buffalo+buffaloes bug+bull+bulldog+bullfrog+
bumblebee+bunny+bunting burro+butterfly+buzzard+calf calico+calves camel+canary+canine+capybara+cardinal+
caribou+carnivore+carp cat+caterpillar+catfish+cattle centipede+chameleon+cheetah+chick+chicken+chihuahua+chimp+
chimpanzee+chipmunk+clam+clownfish cobra+cockroach+cod collie+colt+condor+coot+copperhead+coral+cottontail+
cougar+cow+coyote+crab+crane+crayfish+creature+cricket+critter+crocodile+crow+crustacean+cub+cuckoo+dachshund+
deer dinosaur+dodo+dodoes doe+dog+doggie+doggy dolphin+donkey+doodlebug dove+dragon+dragonfly+drone+duck+
duckling+eagle+earthworm+eel+elephant+elk+emu+equine+ewe+falcon+fawn+feline+ferret+filly+finch+firefly+fish+
flamingo+flamingoes flea+fledgeling+fledgling+flounder+fly+foal+fowl+fox+frog+fry+gander+gazelle+geese gelding+
giraffe+gnat+gnu+goat+goldendoodle goldfish+goose gopher+gorilla+gosling+grasshopper+greyhound+grizzly+grouse+
grub+gull+guppy+haddock+halibut+hamster+hare+hawk+hedgehog+heifer+hen+heron+herring+hippopotami hippopotamus
hog+hornet+horse+horsefly+hound+housecat+housefly+human humans hummingbird+husky+hyena+iguana+insect+
invertebrate jackal+jaguar+jay+jellyfish+kangaroo+kid+kingfisher+kit+kite+kitten+kitty+kiwi+koala+kraken lab+
labradoodle+ladybug+lamb+lark+larva larvae leech+lemming leopard+lice lion+lioness+livestock lizard+llama+
lobster+locust+longhorn+loon+lop+louse lovebird+lynx+mackerel+maggot+magpie+mallard+mammal+mammoth+mare+
marsupial+meerkat+mice mink+minnow+mite+mockingbird+mole+mollusc+mollusk+monarch monarchs mongrel+monkey+
monkfish moose mosquito+mosquitoes moth+mouse mule+mussel+mustang+mutt+nag+newt+nightingale+nit+octopi octopus+
opossum orangutang+orangutans orca+ostrich+otter+owl+oxen oyster+palomino+panda+panther+parakeet+parrot+
partridge+peacock+pelican+penguin+perch+pest+pet+pheasant+pig+pigeon+pike+piranha+pitbull+plankton pointer+pony+
poodle+porcupine+porpoise+possum+poultry prawn+predator+primate pug+puma+pup+pupa puppy+puss python+quadruped+
quail+rabbit+raccoon+racoon ram+rat+rattler+rattlesnake+raven+ray+reindeer+reptile+retriever+rhino+rhinoceros+
roach+robin+rodent+rook+rooster+rottweiler+salmon sardine+sasquatch scallop+schnauzer+scorpion+seagull+seahorse+
seal+serpent+setter+shark+sheep shellfish+shepherd+shrew+shrimp+skate+skunk+sloth+slug+smelt+snail+snake+
snapper+snipe+sole+sow+spaniel+sparrow+spider+sponge+squid+squirrel+stag+stallion+starfish+starling+steer+
stegosaurus stinkbug+stork+stray+stud+swallow+swan+swift+swine swordfish+tabby+tadpole+tarantula+tarantulae teal
termite+terrier+thoroughbred tick+tiger+toad+tomcat+tortoise+toucan+triceratops trout tuna+turkey+turtle+
unicorn+urchin+velociraptor vermin vertebrate+viper+vole vulture+walleye+walrus+wasp+watchdog+weasel+whale+
wildcat+wildlife wolf wolves woodchuck+woodpecker+worm+wren+yak+yearling+yeti+zebra+
    `),
  },
  food: {
    ask: 'Spell a food or drink',
    many: 'foods or drinks',
    words: words(`
acai acorn+alcohol+ale+almond+anchovy+appetiser+appetizer+apple+apricot+artichoke+asparagus avocado+bacon bagel+
bake baloney balsamic banana+barbecue+barbeque+barley basil bass+batter+bean+beef+beer+beet+berry+beverage+
biscuit+bison+bite+bitters blackberry+blueberry+boba bologna booze+bourbon+bran brandy+brat+bread+breadcrumb+
breadstick+breakfast+brew+brie brine broccoli broth+brownie+brunch+bruschetta bubblegum bubbly buffalo+buffaloes
buffet+bun+burger+butter+buttermilk butterscotch cabbage+cacao cake+candy+cannoli cantaloupe+cantaloups caper+
caramel+carb+carrot+cashew+casserole+catfish+catsup cauliflower+caviar cayenne celery cereal+chai champagne+
cheese+cheesesteak+cherry+chestnut+chia chicken+chickpea+chile+chili chilies chilli chip+chipotle chive+
chocolate+chop+chow+chowder+cider+cilantro cinnamon citrus+clam+clementine+clove+cob cobbler+cocktail+cocoa
coconut+cod coffee+cognac+coke+cola+concoction+condiment+cone+confection+cookie+cordial corn+cornflake+cornmeal
cornstarch crab+crabapple+crabcake+crabmeat cracker+crackling+cranberry+crayfish+cream+crepe+crisp+crumb+
crumble+crust+cucumber+cumin cupcake+curd+currant+curry+custard+cutlet+dairy+date+deli+delicacy+dessert+dill+
dim+dinner+dip+dish+donut+dough doughnut+dressing+drink+drumstick+duck+dumpling+eats eclair+eel+egg+eggplant+
endive+entree+espresso+fat+feast+fennel feta fig+filet+fillet+filling+fish+flan+flank flapjack+flatbread+flax
float+flour+food+foodstuff+fowl+frank+frankfurter+fritter+frog+frosting+fruit+fry+fudge+garlic garnish+gelatin
gin+ginger+gingerbread gingersnap+glaze+goat+goose goulash gourd+grain+granola grape+grapefruit+gravy+green+
grits grog grub+gruel gum+gumball+gumdrop+gummy gyoza gyro+habanero+haddock+halibut+ham+hamburger+hash
hashbrown+herb+herring+honey+honeydew+horseradish hotcakes hotdog+hushpuppy+ice+icing+jalapeno+jam+jambalaya
jelly+jellybean+jerk+jerky juice+kale kelp kernel+ketchup kidney+kiwi+lamb+lard latte+leek+leftover+leg+legume+
lemon+lemonade+lentil+lettuce+licorice lime+linguini liqueur+liquor+liquorices liver+loaf loaves lobster+
lollipop+lox lozenge+lunch+luncheon+macaron+macaroni macaroon+macchiato mace+mackerel+maize malt+mandarin+mango+
mangoes maple+margarine margarita+marinade+marmalade marrow+marshmallow+martini+masala mash mayo mayonnaise mead
meal+meat+meatball+melon+melt+meringue+merlot milk+millet mince+mincemeat mint+miso mocktail+mojito+molasses
mole+morsel+mousse+muffin+mush mushroom+mussel+mustard mutton naan nectar nectarine+nibble+noodle+nori nosh
nougat nourishment nugget+nut+nutmeg oat+oatmeal octopus+oil+okra olive+omelet+omelette+onion+orange+oregano
orzo oyster+pancake+panko papaya+paprika parmesan parsley parsnip+partridge+pasta+paste+pastry+pasty+patty+paw+
pea+peach+peanut+pear+pecan+peel+pepper+peppermint+perch+perishables pesto pheasant+pho pickle+picnic+pie+pike+
pineapple+pistachio+pita+pizza+plantain+plum+poke+pomegranate+pop+popcorn popsicle+pork porridge port+porter+
potato potatoes poultry poutine prawn+preserve+pretzel+prosecco protein+prune+pub+pudding+puff+pumpernickel
pumpkin+punch+puree+quail+rabbit+radish+raisin+rasher+raspberry+ration+refreshment+relish+rhubarb rib+rice rind+
roast+roe roll+rosemary roux rum+rump+rye saffron sage+sake+salad+salami+salmon salsa+salt+samosa+sandwich+
sardine+sauce+sauerkraut sausage+scallion+scallop+scotch+seafood seasoning+seaweed+seed+sesame shake+shallot+
shank shellfish+sherbet+sherry+shortening+shot+shrimp+sirloin+slaw slice+slush smelt+snack+snail+snapper+
snowcone+soba soda+sole+soup+soy soya soybean+spaghetti spam+spearmint spelt spice+spinach spread+sprinkle+
sprout+spud+squash+squid sriracha starch+steak+stew+stock+stout+strawberry+stuffing+sub+sugar+sundae+sunflower+
superfood+supper+sushi sweet+swordfish+syrup+taco+takeout+tangerine+taro tart+tartar+tea+tender+tequila+teriyaki
thigh+thyme tidbit+tikka tiramisu titbit+toast+toffee+tofu tomato tomatoes tongue+tonic+topping+tortellini
tortilla+tot+treat+trifle+tripe trout truffle+tuna+turkey+turnip+turnover+udon vanilla veal veg vegetable+
veggie+venison vinegar vodka+wafer+waffle+walnut+water+watermelon+wheat whey whiskey+whisky+wine+wings wrap+yam+
yeast+yoghurt+yogurt yolk+zest zucchini+
    `),
  },
  body: {
    ask: 'Spell a body part',
    many: 'body parts',
    words: words(`
abdomen+ankle+antenna+antennae antler+aorta+appendices appendix+arch+arm+armpit+artery+back+backbone+backside+
bangs beak+beard+behind+belly+bicep+bill+birthmark+bladder+blood bod body+bottom+bowel+braid+brain+brow+bun+
bunion+bust+calf callus+calves canine+capillary+cartilage+cell+cheek+chest+chin+claw+collarbone+colon+
complexion+core cornea+cortex+cranium+crown+curl+cuticle+diaphragm+digit+dimple+dreadlock+ear+eardrum+elbow+
epidermis+esophagus+eye+eyeball+eyebrow+eyelash+eyelid+face+fang+feather+feet fin+finger+fingernail+fingerprint+
fingertip+fist+flank+flesh flipper+foot forearm+forefinger+forehead+foreleg+freckle+fringe+fur+gill+gizzard+
gland+glutes goatee+gullet+gum+gut+hair+hairline+hamstring+hand+head+heart+heel+hide+hip+hock+hoof+hooves horn+
incisor+index+instep+intestine+iris+jaw+jawbone+jawline+joint+jowl+jugular+kidney+knee+kneecap+knuckle+lap+
larynx lash+leg+lens+lid+ligament+limb+lip+liver+lobe+lock+lung+mandible+mane+marrow+midriff mohawk+molar+mole+
moustache+mouth+muscle+mustache+muzzle+nail+nape navel+neck+nerve+neuron+nose+nostril+organ+ovary+palate+palm+
pancreas+paunch+paw+pecs pelt+pelvis+pigtail+pit+plumage ponytail+pore+posterior+pouch+pupil+quad+quill+rear+
retina+rib+ringlet+rump+scale+scalp+scar+scruff seat+shank+shell+shin+shoulder+side+sinew+sinus+skeleton+skin+
skull+snout+socket+sole+spine+spleen stinger+stomach stomachs stubble tail+talon+tastebud+teeth temple+tendon+
tendril+tentacle+thigh+throat+thumb+thyroid tissue+toe+toenail+tongue+tonsil+tooth torso+trunk+tummy+tush+tusk+
udder+uterus+vein+ventricle+vertebra vertebrae waist+waistline+whisker+windpipe+wing+wishbone+womb+wrinkle+
wrist+
    `),
  },
  clothes: {
    ask: 'Spell something to wear',
    many: 'things to wear',
    words: words(`
accessory+apparel+apron+armor+armour+attire+backpack+badge+band+bandage+bandana+bandanna+barrette+bathrobe+bead+
bedclothes belt+beret+bib+bikini+blazer+blindfold+blouse+blush+boa+bodice+bodysuit+bonnet+boot+bootees bootie+
bottoms bow+bowtie+boxer+brace+bracelet+brassiere+briefs brooch+buckle+button+cameo+camouflage+cap+cape+
cardigan+cashmere cast+catsuit+chain+chaps charm+cleat+cloak+clog+clothes clothing coat+collar+contacts cords
corduroy+corsage+corset+costume+cotton+couture cowl crown+crucifix+cuff+cutoffs denim+deodorant+derby+diamond+
diaper+disguise+drawers dress+duds earpiece+earring+ensemble+epaulet epaulette+eyepatch facemask+fatigues fez
fezzes flannel+flat+fleece+flipper+footwear frames frock+fur+garb garland+garment+garter+gauntlet+gear+gem+
gingham girdle+glasses glove+goggles gown+habit+hairband+hairclip+halter+handkerchief harness+hat+headscarf
headscarves headset+heel+helmet+holster+hood+hoop+hose+hosiery jacket+jeans jersey+jewel+jewellery+jewelry
jockeys jumper+kerchief+kerchieves khaki+kicks kilt+kimono+kneepad+knickers knit+lace+lapel+laurel+leather
legging+lei+lenses leotard+linen+lingerie lipstick+loafer+locket+makeup mantle+mascara+mask+medal+medallion+
mini+minidress mink+mitt+mitten+moccasin+mohair muff+muffler+mule+neckerchief+necklace+necktie+negligee+
nightgown+nylon+ornament+outfit+overall+overcoat+pajama+pant+parka+patch+pearl+pendant+perfume+petticoat+
piercing+pin+plaid+platforms polo+poncho+ponytail+pullover+pump+purse+pyjamas rags rainboot+raincoat+rayon
regalia ribbon+ring+robe+rollerblades romper+rosary+rouge+ruby+sandal+sari+sash+satin scarf+scarves scrubs
seatbelt+shades shawl+shift+shirt+shoe+shoelace+short+silk+skate+ski+skirt+skort+slacks sleepwear sleeve+
slicker+slides sling+slip+slipper+smock+snapback sneaker+snowpants snowshoe+snowsuit+sock+spat+specs spikes
splint+spur+stiletto+stilettoes stocking+stole+strap+streetwear stud+suede suit+sundress+sunglasses sunhat+
sunscreen+sweater+sweats swimsuit+swimwear tails tank+tartan+tee+threads tiara+tie+tights toga+top+toupee+
tracksuit+trainer+trouser+trunks tunic+turban+turtleneck+tutu+tux+tuxedo+tuxedoes tweed+undergarment underpants
undershirt+underwear uniform+veil+velour velvet vest+vestment+visor+watch+wear+wedge+wig+wool woolens woolies
woollens wrap+wristband+wristwatch+zipper+
    `),
  },
  color: {
    ask: 'Spell a color',
    many: 'colors',
    words: words(`
almond amber amethyst apricot aqua aquamarine ash auburn avocado azure beige berry black+blackberry blond+blonde
blue+bluebell bluish blush brass brick bronze+brown+brownish brunette bubblegum buff butter butterscotch camel
canary caramel cardinal carrot champagne charcoal cherry chestnut chocolate chrome cinnamon clay cobalt cocoa
coffee copper coral cranberry cream crimson cyan dandelion denim ebony eggplant emerald fawn fern flax flesh
garnet ginger gold+golden grape graphite gray+grayish green+greenish grey+hazel heather honey honeydew hyacinth
indigo ivory jade jasmine khaki lavender lemon licorice lilac lime linen magenta magnolia mahogany maize mango
marigold maroon+mauve melon merlot midnight mint moonstone moss mousy mushroom mustard navy neon nutmeg oatmeal
olive onyx opal orange+orchid oyster papaya pastel+peach peacock pearl pewter pine pink+pinkish pistachio
platinum plum primrose pumpkin purple+purplish rainbow raisin raspberry raven red+reddish rose rosy rouge royal
ruby+ruddy rust saffron sage salmon sand sandy sapphire scarlet shamrock silver+silvery sky slate snow snowy
spearmint spruce steel stone straw strawberry sunflower tan+tangerine tawny teak teal thistle toffee tomato
topaz tulip turquoise+vanilla violet+walnut watermelon wheat white+whitish wine yellow+
    `),
  },
  number: {
    ask: 'Spell a number',
    many: 'numbers',
    words: words(`
bazillion billion+billionth+couple+double+dozen+duo+eight+eighteen+eighteenth+eighth+eightieth+eighty+eleven
eleventh+fifteen fifteenth+fifth+fiftieth fifty+first+five+fortieth forty+four+fourteen+fourteenth+fourth+
gazillion half halves hundred+hundredth+infinity+integer+million+millionth+myriad+naught+nil nine+nineteen
nineteenth+ninetieth+ninety+ninth+nought+null one+pair+quadruple+quarter+quartet+quintet+score+second+seven+
seventeen+seventeenth+seventh seventieth+seventy+single+six+sixteen sixteenth+sixth+sixtieth sixty+ten+tenth+
third+thirteen thirteenth+thirtieth+thirty+thousand+thousandth+three+trillion+trillionth+trio+triple+triplet+
twelfth+twelve twentieth+twenty+two+zero+zeroes zillion+
    `),
  },
  plant: {
    ask: 'Spell a tree or plant',
    many: 'trees or plants',
    words: words(`
acai algae almond+aloe apple+apricot+artichoke+ash+asparagus aspen+avocado+azalea+bamboo+banana+barley basil bay
bean+beanstalk+beech+beet+berry+birch+blackberry+bloom+blossom+bluebell+blueberry+bluegrass broccoli broom
brush+bud+bulb+bush+buttercup+cabbage+cacao cacti cactus+cane+cantaloupe+carnation+carrot+cashew+catnip
cauliflower+cayenne cedar+celery cherry+chestnut+chia chickpea+chile+chili chilli chive+cilantro citrus+
clementine+clove+clover+cocoa coconut+coffee+conifer+corn+cornstalk+cotton+cottonwood+crabapple+cranberry+
crocus+crop+cucumber+cumin currant+cypress+daffodil+daisy+dandelion+dill+dogwood+ebony eggplant+elder+elm+
endive+evergreen+fennel fern+fig+fir+flax flora flower+flytrap+foliage fruit+fungi fungus+gardenia+garlic
geranium+ginger+gourd+grape+grapefruit+grapevine+grass+greenery greens habanero+hardwood+hay hazel heather
hedge+hemlock+hemp herb+hickory+holly honeydew+honeysuckle+hops horseradish hyacinth+iris+ivy+jade jalapeno+
jasmine+juniper+jute kale kelp kiwi+laurel+lavender leek+legume+lemon+lentil+lettuce+lichen+lilac+lily+lime+
lotus+magnolia+mahogany+maize mandarin+mango+mangoes mangrove+maple+marigold+marrow+melon+millet mint+mistletoe
moss+mushroom+mustard nectarine+nettle+nightshade nutmeg oak+oat+okra olive+onion+orange+orchid+oregano palm+
pansy+papaya+papyrus parsley parsnip+pea+peach+peanut+pear+pecan+peony+pepper+peppermint+perennial+petunia+pine+
pineapple+pistachio+plant+plantain+plum+poinsettia+pomegranate+poplar+poppy+posy+potato potatoes primrose+prune+
pumpkin+radish+raspberry+redwood+reed+rhododendron rhubarb rice rose+rosebush+rosemary rue+rush+rye saffron
sage+sagebrush sapling+scallion+scrub+seaweed+seedling+sesame shamrock+shoot+shrub+shrubbery+sod soy soya
soybean+spearmint spinach sprout+spruce+squash+strawberry+succulent+sunflower+tangerine+taro tea+teak thicket+
thistle+thyme toadstool+tobacco tomato tomatoes tree+truffle+tulip+turf turnip+underbrush vanilla veg vegetable+
vegetation veggie+vine+violet+walnut+watermelon+weed+wheat willow+yam+zucchini+
    `),
  },
  family: {
    ask: 'Spell a family member',
    many: 'family members',
    words: words(`
ancestor+aunt+auntie+aunty babe+baby+boy+bride+bridegroom+bro+brother+child children clan+cousin+dad+daddy+
daughter+descendant+descendent elder+father+fiance+fiancee+folk+forefather+girl+godchild godchildren godfather+
godmother+godparent+gram+gramps gran+grandad+grandchild granddad+grandfather+grandkid+grandma+grandmother+
grandpa+grandson+granny+groom+guardian+heir+housewife housewives husband+infant+junior+kid+kin kinfolk+lad+mama+
mamma mate+matriarch matriarchs mom+momma+mommy+mother+mum+mummy+nan+nanny+nephew+newborn+newlywed+niece+
offspring papa+parent+partner+patriarch patriarchs pop+progeny quad+quadruplet+quintuplet+relation+relative+
sibling+sis sissy sister+son+sonny spouse+toddler+tot+triplet+twin+tyke+uncle+widow+widower+wife wives
youngster+
    `),
  },
  job: {
    ask: 'Spell a job',
    many: 'jobs',
    words: words(`
abbot+accountant+accounting acrobat+acting actor+actress+admiral+adventurer+adviser+advisor+agent+aide+airman
ambassador+analyst+anchor+angler+announcer+apprentice+arbitrator+archbishop+archeologist archer+architect+army+
artisan+artist+artistes assessor+assistant+astronaut+astronomer+athlete+attache+attendant+attorney+auctioneer+
auditor+author+aviator+bailiff baker+ballerina+banker+banking barber+bard+baritone+baron+bartender+baseman
batter+beautician+bellboy+bellhop+biographer+biologist+bishop+blacksmith+blocker blogger+bodyguard+bookkeeper+
boss+botanist+bowler+boxer+breeder+brewer+bricklayer+broker+bugler+builder+bullfighter+businessman+butcher+
butler+buyer+caddie+caddy cadet+captain+cardinal+caretaker+carpenter+carpentry carrier+cartographer cartoonist+
carver+cashier+catcher+caterer+cellist+chairman+chairperson+chancellor+chaperone+chaplain+chauffeur+chef+
chemist+chief+chieftain+chiropractor cleaner+clergyman+cleric+clerk+clown+coach+cobbler+collector+colonel+
comedian+comic+commandant+commander+commentator+commissioner commodore+composer+conductor+congressman+consul+
contractor+controller+cook+cop+coroner+corporal+cosmonaut+councillor+councilor+counsellor+counselor+courier+
cowboy+cowgirl+coworker+craftsman+crew+critic+curator+custodian+cutter+cyclist+czar+dancer+deacon+dealer+dean+
decorator+deejay+defender+delegate+dentist+deputy+designer+detective+developer+digger+diplomat+director+
dishwasher+diver+doc+doctor+doorman+draftsman+dramatist+draughtsman+dressmaker+driver+druggist+drummer+duchess+
duke+earl+ecologist+economist+editor+educator+electrician+emir+emissary+emperor+employee+employer+empress+
engineer+engraver+entertainer+entomologist envoy+examiner+exec+explorer+exporter+extra+farmer+farming fiddler+
fielder+fighter+filmmaker+financier+firefighter+fireman+fisherman+fishing fitter+flautist+florist+flutist+
foreman+forester+founder+friar+fundraiser+gambler+gamer+gardener+general+geneticist+geologist+gladiator+goalie+
goalkeeper+goldsmith+golfer+governess+governor+grader+grocer+groom+grower+guard+guardian+guide+gunner+guru+
gymnast+gynecologist hacker+hairdresser+handler+harpist+harvester+healer+helper+herald+historian+horseman host+
hostess+housekeeper+humorist+hunter+hypnotist+illustrator+imam importer+influencer+innkeeper+inspector+
instructor+insurer+intern+interpreter+interviewer+inventor+investigator investor+jailer+jailors janitor+jester+
jeweler+jeweller+jockey+journalist+judge+juggler+juror+kaiser keeper+kicker+king+knight+laborer+labourer+
landlady+landlord+lawmaker+lawyer+leader+lecturer+legislator+librarian+lieutenant+lifeguard+lineman linguist+
lobbyist+locksmith+logger+longshoreman+lord+lumberjack+machinist+magician+magistrate+magnate+maid+mailman+major+
maker+manager+manicurist+manufacturer marine+mariner+marketer+marshal+mason+master+matador+matchmaker+mate+
matron+mayor+mechanic+mediator+medic+mentor+mercenary+merchant+messenger+midwife midwives milkman+miller+
milliner+mime+miner+mining minister+minstrel+missionary+model+modeling moderator+mogul+monarch monarchs monitor+
monk+mountaineer+mover+mower+musician+nanny+narrator+naturalist+navigator+navy+negotiator+neurologist+
newscaster+novelist+nun+nurse+nursemaid+nursing obstetrician officer+official+operator+optician+optometrist+
orator+orderly+organist+organizer+orthodontist owner+packer+padre+page+painter+panelist+paperboy+paramedic+
parson+pastor+pathologist+pawnbroker+peacemaker+peddler+pediatrician pedlar+performer+pharmacist+philosopher+
photographer physician+physicist+pianist+pilot+pioneer+pirate+pitcher+planner+planter+player+playwright+plumber+
plumbing poet+police policeman+policewoman+policing politician+pollster+pope+popstar+porter+postman+postmaster+
potter+preacher+premier+president+priest+priestess+prince+princess+principal+printer+private pro+producer+
professor+programmer+promoter+prosecutor+prospector+psychiatrist psychic+psychologist publisher+pundit+
quarterback+queen+rabbi+racer+rancher+ranger+rapper+realtor receiver+receptionist recruit+rector+ref+referee+
regent+registrar+rep+reporter+researcher+retailer+reverend+reviewer+rider+rockstar+ruler+runner+sailor+sales
salesman+salespeople salesperson+saleswoman+satirist+scholar+scientist+scorer+scout+scribe+sculptor+seaman+
seamstress+secretary+seer+seller+senator+sensei sentinel+sentry+sergeant+servant+server+serviceman+settler+
shaman shamans shepherd+sheriff+showman+shrink+silversmith+singer+sitter+skater+skier+skipper+smith+sniper+
sociologist+soldier+solicitor+soloist+soprano+spaceman+speaker+specialist+spinner+spokesman+spokespeople
spokesperson spokeswoman+spy+squire+staff staffer+star+statesman+statistician stenographer steward+stewardess+
stockbroker+storekeeper+streamer+striker+strongman+student+stuntman+stylist+sub+sultan+super+supervisor+
supplier+surfer+surgeon+surveyor+sweeper+swimmer+tailor+tamer+tanner+teacher+teaching+teamster+tech technician+
techs teller+temp+tenor+tester+theologian+theorist+therapist+timekeeper+tinker+trader+trainee+trainer+trapper+
treasurer+trooper+trucker+trustee+tsar+tuner+tutor+tycoon+typist+ump+umpire+understudy+undertaker+upholsterer+
usher+valet+vendor+vet+veterinarian vicar+virtuoso+virtuosoes vocalist+waiter+waitress+warden+warrior+washer+
watchman+weaver+welder+whaler+wholesaler+woodsman+worker+wrangler+wrestler+writer+yogi+zookeeper+zoologist+
    `),
  },
  vehicle: {
    ask: 'Spell a way to travel',
    many: 'ways to travel',
    words: words(`
aeroplane+aircraft airline+airliner+airplane+amble+ambling ambulance+ark+auto+automobile+aviation backpacking
balloon+barge+barque battleship+beetle+bicycle+bicycling bike+biking biplane+blimp+boat+boating bobsled+
bobsledding bomber+boxcar+broom+bug+buggy+bulldozer+burro+bus+busing cab+caboose+camel+camper+canoe+canoeing
canter+cantering car+caravan+carriage+carrier+cart+chariot+chopper+climb+climbing clipper+coach+commute+
commuting convertible+convoy+coupe+craft+crane+crawl+crawling cruise+cruiser+cruising cutter+cycle+cycling dash+
dashing dinghy+dogsled+donkey+drive+driving drone+elephant+elevator+escalator+feet ferry+fighter+firetruck+
flight+float+fly+flying foot freighter+frigate+galley+gallop+galloping glide+glider+gliding gondola+hearse+
helicopter+hike+hiking hitch+hitchhike+hitchhiking hitching hop+hopping horse+horseback houseboat+hoverboard+
hybrid+hydroplane+icebreaker+jalopy+jaywalk+jaywalking jeep+jet+jetpack+jetting jog+jogging journey+journeying
jump+jumping kart+kayak+kayaking leap+leaping lifeboat+lift+limo+limousine+liner+llama+locomotive+loping lorry+
luge march+marching metro+mini+minivan+monorail+moonwalk+moped+motor+motorcade+motorcycle+motoring mule+mustang+
paddle+paddleboard+paddling parachute+parachuting pedal+pedaling pedalling pickup+piggyback+plane+plod+plow+
pontoon+pony+pram+punt+quad+race+racecar+racer+racing raft+rafting rail+railcar+railroad+railway+ramble+rambling
rickshaw+ride+rideshare riding rig+roadtrip+roam+roaming rocket+roll+roller+rollerblade+rolling rove rover+row+
rowboat+rowing run+running sail+sailboat+sailing saucer+saunter+sauntering scamper+schooner+scoot+scooter+
scooting scurry+sedan+semi+ship+shuffle+shuttle+skate+skateboard+skating ski+skiing skip+skipping sled+sledding
sleigh+slide+sliding snowplough+snowplow+snowshoe+snowshoeing spacecraft+spaceship+speedboat+sprint+sprinting
stagecoach+starship+steamer+steamroller+streetcar+stride+striding stroll+stroller+strolling strut+strutting sub+
submarine+subway+surf+surfboard+surfing swim+swimming tandem+tank+tanker+taxi+taxicab+teleport+teleporting
tiptoe+tiptoeing toboggan+tobogganing tour+touring towboat tractor+trailer+train+tram+tramp+transit+transport+
travel+traveling travelling trawler+trek+trekking tricycle+trip+trolley+trot+trotting truck+trucking trudge+
trudging tube+tubing tug+underground+unicycle+van+vehicle+vessel+voyage+voyaging waddle+waddling wade+wading
wagon+walk+walking wander+wandering warship+whaler+wheel+wheelbarrow+wheelchair+wheeling wing+yacht+yachting
    `),
  },
};

/**
 * Words that fit but are starred in data/words.txt (the game counts them but
 * never suggests them), such as "gecko" and "stepmom". Never ask for or show
 * one of these; only accept it when a player finds it.
 */
export const RARER = {
  animal: words(`
aardvark+abalone+adder+albacore+albatross+alpaca+amebae anaconda+anemone+aphid+arachnid+arthropod+bantam+
barracuda+basset+beluga bighorn+bivalves blowfly+bluefish+bluegill+bluejay bobwhite+brontosaurus budgerigar+
budgie+bullock+buntings caiman caimans calicoes carps catbird+cetacean+chamois chickadee+chigger+chinchilla+
cicada+cockatoo+cockerel+cockles codfish+conch+conchs corgi+cormorant+cowbirds crawdad+crawfish croc+cuttlefish+
cygnets dalmatian+dingo dingoes dino doberman dobermans dogfish+doggo dormice dormouse drake+dromedary+duckbill+
eaglet+earwig+egrets ermines flatfish+foxhound+gadfly+gamecock+gator+gecko+geckoes gerbil+gibbon+glowworm+
goldfinch+grackle+griffin+groundhog+grouper harrier herbivore+hippo+honeybee+hookworm+horsey hydra+ibex ibis
impala+inchworm insectivore+jackrabbit+katydid+kestrel+killdeer+koi krill ladybird+lamprey+lapdog+lemmings
lemur+macaque macaw+mamba+manatee+mandrill+manta mantis+marlin+marmoset+marmot+mastiff+mastodon+mayfly+merino
midges millipede+mongoose+moray+mouser+mullet+muskox muskrat+narwhal+nautilus+nematode+nuthatch+ocelot+omnivore+
opossums orangutan oriole+osprey+owlets pachyderm+peafowl peahen+phoenix+piggy+piglet+pinto+platypi platypus+
polecat+polliwog+pollywog+pooch+porker+pronghorn+pterodactyl+puffer+puffin+pusses pussycat+quahogs racehorse+
racoons roadrunner+roundworm+sailfish+salamander+sandpiper+sauropod+seabird+sheepdog+silkworm+silverfish+
skylark+snowbird+sockeye songbird+steed+stingray+sturgeon+sunfish+tapeworm+tapirs tarpon+terrapin+thrush+
tigress+titmouse trotter+trouts tsetse turtledove+varmint+vixen+wallaby+warbler+warhorse+warthog+waterfowl+
weevil+whippet+whippoorwill wildebeest+wildfowl+wolfhound+wolverine+wombat+woodcock+workhorse+
  `),
  food: words(`
absinthe agave aioli alfalfa allspice anise aniseed antipasto+aperitif+applesauce arugula baguette+baklava
barbacoa beechnut+beefcake+beefsteak+biryani bisque blintz+bonbon+borscht bouillon+breadfruit+brioche+brisket+
buckwheat burrito+butternut+calamari+canape+canola cappuccino+caraway cardamom+cassava+ceviche chard cheddar
cheeseburger cheesecake+chicory+chitlins chitterlings chorizo chutney+ciabatta citron+claret coleslaw collard
compote+cordials coriander cornbread couscous crawfish creamer+creme croissant+croquette+crouton+crudites
cruller+crumpet+daiquiri+danish+decaf+edamame eggnog elderberry+empanada enchilada+escarole+fajita+falafel
filberts fishcake+fondant+fondue+frappe+fricassee+froyo fruitcake+garbanzo+gazpacho gelato gherkin+giblet+
gnocchi gooseberry+gouda goulashes gratin grouper guac guacamole guava+gumbo+haggis halal hardtack hazelnut+
highball+hoagie+hominy hooch hotcake huckleberry hummus java jawbreaker+jello jujube+julep+kabob+kebab+kebob+
kibble kielbasa+kimchi kipper+kohlrabi kombucha kumquat+lager+lasagna+lasagne+limeade+linguine linseed
liverwurst loganberry+loin+lychee+manna marinara marjoram marzipan matcha matzo+matzoh+meatloaf mescal
milkshake+mimosa+minestrone mocha+mochi moonshine mozzarella mulberry+mullet+munchies nacho+nougats nutmegs
oatcake+orangeade+paella+panini parfait+pastrami pawpaw+penne peppercorn+pepperoni+persimmon+piccalilli
pickerel+pierogi pilaf+pimento+pimiento+pinto+popover+popper+potluck+potpie+praline+quahogs quesadilla queso
quiche+quince+quinoa ragout ramen ravioli ricotta rigatoni risotto+romaine rutabaga+saltine+sangria sarsaparilla
sashimi satay scampi schnapps scone+seltzer+semolina shiitake shortbread shortcake+slider+slushy smoothie+
smorgasbord sockeye sorbet+sorghum souffle sourdough+spareribs spritz+spritzer+spumoni stirfry strudel+sucrose
sugarcane sukiyaki sultana+sweetbread+sweetener+sweetmeat+taffy+takeaway tamale+tamarind+tandoori tangelo+tapas
tapioca taquito tarragon+tater+teacake+tempura tenderloin+toddy+tostada treacle trouts turmeric+vermicelli
vermouth victuals vinaigrette wasabi watercress wholewheat wiener+wonton+yogurts zests ziti zwieback
  `),
  body: words(`
abs adenoid+adrenals afro+baleen bellybutton+bloods bone+breast+breastbone+carpal+cerebellum+cerebrum+cheekbone+
clavicle+coccyx+cochlea cowlick+earlobe+epiglottis+eyeteeth eyetooth femur+fibula+follicle+forefeet forefoot
forelimb+forelock+gallbladder+haunch+hindquarter+hipbone humerus hump+larynxes loin+medulla midriffs mullet+
noggin+patella+pectoral+peepers phalanges phalanx+pharynx+pincer+pinkie+pinky potbelly+proboscis+quadriceps
ribcage+scapula+septum+shinbone+sideburns sternum+thorax+thumbnail+thyroids tibia+trachea+tresses triceps
underarm+underbelly+uvula+visage+wattle+wingspan+
  `),
  clothes: words(`
anklet+anorak argyle+armband+ascots babushka+bangle+bathers beanie+bearskin+bling bloomer+bootee boutonniere+
bra+breastplate+breeches brogue+buckskin+burka+burqa+bustier caftan+calfskin camisole+camo cassock+chambray
chemise+chinos choker+civvies cologne+coronet+coverall+cravat+crinoline+crocs cufflink+culottes cummerbund+
dashiki+deerskin diadems dungaree+duster+earbud+earmuff+earphone+earplug+epaulets ermines eyeglasses eyeliner+
eyeshadow fedora+finery fishnet+gabardine+gaiter+galosh+getup+goatskin+hairnet+hairpiece+hairpin+hankie+hanky
headband+headdress+headgear headphone+hijab hoodie+housecoat+insole+jacquard jammies jean jewelries jockstrap+
jodhpurs jumpsuit+kaftan+knitwear lambskin+lanyard+leathers lifebelt loincloth+mackintosh+makeups maxi
miniskirt+moleskin monocle+mukluks muslin muumuu+nightcap+nightclothes nightie+nightshirt+oilskins onesie+
overshoe+oxford+pantaloons panties pantsuit+pantyhose pinafore+polyester+pyjama sackcloth sarong+scrunchie+
scrunchy seersucker sheepskin+shirtsleeve+signet+skivvies skullcap+sombrero+spacesuit+spandex sportswear
stetson+sunblock+suspenders sweatpants sweatshirt+tailcoat+tankini thong+topcoat+trousseau+underclothes undies
velveteen waders waistband+waistcoat+wetsuit+windbreaker+wraparound+yarmulke+
  `),
  color: words(`
azures bisque blackish blueish bone burgundy carmine cerulean chartreuse claret cornflower eggshell flaxen
fuchsia greyish gunmetal lavenders mocha mulberry periwinkle pinky rosewood russet sangria sepia sienna taupe
terracotta ultramarine verdigris vermilion wisteria yellowish yellowy
  `),
  number: words(`
deuce+elevens fiftieths fortieths foursome+nineteens septet+sevenths sextet+sixtieths thirteens twelves twosome+
umpteen umpteenth
  `),
  plant: words(`
acacia+agave alfalfa anemone+anise arrowroot arugula balsa balsam bayberry+begonia+belladonna bonsai boxwood
bracken bramble+breadfruit+briar+buckeye+buckwheat bulrush+butternut+camellia+camomile+canola caraway cardamom+
cassava+cattail+chamomile+chaparral+chard chickweed chicory+citron+clematis+collard columbine+coriander
cornflower+cowslips creeper+dahlia+delphinium+duckweed elderberry+eucalypti eucalyptus+filberts forsythia+
foxglove+fuchsia+garbanzo+ginkgo+ginkgoes ginseng gladiola+gladioli gladiolus+goldenrod gooseberry+guava+
hawthorn+hazelnut+hazels henna hibiscus+hollies hollyhock+houseplant+huckleberry hydrangea+jonquils kohlrabi
kumquat+larkspur+lavenders loganberry+lupine lupus lychee+mandrake+marjoram mesquite+milkweed+mimosa+mulberry+
myrtle+narcissus+nasturtium+nutmegs oleander+palmetto+palmettoes pampas pawpaw+periwinkle+persimmon+quince+
quinoa ragweed rattan rosebud+rosewood+rutabaga+saguaro+sandalwood sequoia+shiitake snapdragon+snowdrop+
softwood+sorghum sugarcane sumac sycamore+tamarind+tarragon+topiary tuber+tumbleweed+turmeric+verbena+
wallflower+wasabi watercress waterlily+wildflower+wisteria+wormwood yucca+zinnia+
  `),
  family: words(`
firstborn+forebear+goddaughter+godson+grandparent+grannie heiress+househusband hubby+inlaw kiddie+kiddo+kiddy
kinsfolk kinsman+kinswoman mammas missus nana pappy poppa+quints stepbrother+stepchild stepchildren stepdad+
stepdaughter stepfather+stepmom+stepmother+stepparent+stepsister+stepson+wifey
  `),
  job: words(`
actuary+adjuster+agronomist+airmen alderman+anchorman anchorwoman anesthetist+animator+anthologist+appraiser+
archivist+artiste assembler+astrologer+aviatrix+babysitter+barista+barkeep+barker+barmaid+barman+baroness+
barrister+bassist+batsman+beekeeper+bellman biochemist+boatman+boatswain+bombardier+bookie+bookmaker+bookseller+
bouncer+bowman+brakeman+broadcaster+buccaneer+bursar+busboy+cabbie+cabby cabinetmaker caliphs calligrapher
cameraman cantors canvasser+cardiologist caregiver+caricaturist caroler+caseworker+cattleman cavalryman
chairwoman chambermaid+charwoman cheerleader+chorister+chronicler+clarinetist+clinician+clothier+coachman+coder+
columnist+comedienne+comptroller+concierge+confectioner conjurer+conjuror+conservator+constable+consultant+
copilot+copyist+copywriter+costumer+councilman councilwoman cowhand+cowpoke+crewman+cricketer+crier+crooner+
croupier+dairyman+deckhand+demographer+dietician+dietitian+docent+drafter+driller embalmer+embryologist emcee+
entrepreneur essayist+etymologist+executive+exterminator falconer+farmhand+farrier+fencer+ferryman+fisher+
footman+forecaster+framer+freelancer+fullback+gamekeeper+gaoler+gaucho+geisha+gendarme+genealogist+geographer+
ghostwriter+glazier+goaltender+goatherd+gofer+gondolier+greengrocer+greeter+grenadier+groomer guardsman
guitarist+gunsmith+haberdasher+hairstylist+halfback+handyman+hatter+hauler+headhunter+headmaster+headmistress
helmsman+herder+herdsman+homemaker+horsemen hotelier+housemaid+huntress+huntsman+hygienist+impersonator
infantryman infielder+internist+jailor joiner+journeyman knitter+lancer+landowner landscaper+lawgiver+lawman+
legionnaire+lifesaver+linebacker+linemen loader+lumberman lyricist+maestro+manservant mapmaker+masseur+masseuse+
metallurgist militiaman milkmaid+mineralogist modeler+modeller mortician+muralist+musicologist musketeer+
newsboy+newsman+newspaperman ninja+notary+nurseryman nutritionist oarsman+oboist+ombudsman osteopath+outfielder+
outfitter+palmist+papergirl+paralegal+patrolman philologist+physiologist picker+piper+pitchman+plasterer+
plowman+podiatrist+poetess+prefect+privateer+prizefighter proctor+proofreader+provost+publicist+pugilist+punter+
puppeteer+purser+quilter+radiologist+recruiter+refiner+repairer+repairman restaurateur restorer+rifleman+rigger
ringmaster+roadie+roofer+roustabout+rower+salesclerk+samurai saxophonist+schoolmarm+schoolmaster scoutmaster+
screenwriter scriptwriter seafarer+seismologist servicewoman sharpshooter shearer+shepherdess shipbuilder+
shipper+shoemaker+shogun+shopkeeper+shortstop+showgirl+skydiver+sleuth+songster+songwriter+soothsayer+sorter+
sportscaster sportsman sportswoman spotter+stagehand+starlet+stationer+steeplejack+stevedore+stoker+storyteller+
strategist+swordsman tactician+taster+taxidermist+technologist thatcher+tinsmith+toastmaster+tobacconist+
toreador+toxicologist tracker+tradesman tragedian+translator+trombonist+trumpeter+typesetter+typographer+
underwriter+urologist+veejays viceroy+vintner+violinist+violist+viscount+vizier+vlogger+watchmaker+weatherman
webmaster+wheelwright+whittler+woodcutter+yachtsman yeoman+yodeler+
  `),
  vehicle: words(`
airship+backhoe+barques broomstick+carousel+carpool+carpooling catamaran+chairlift+clunker+copter+ferryboat+
ferrying flatbed+flatboat+flatcar+forklift+funicular+galleon+gunboat+handcar+hatchback+hayride+hovercraft+hummer
hydrofoil+jetliner+longboat+lope+minibike+minibus+mosey+moseying motorbike+motorboat+motorcar+outrigger+oxcart+
pogo powerboat+pushcart+racehorse+roadster+runabout+seaplane+semitrailer+sidecar+skiffs skydive skydiving
sledge+sleepwalk+snowboard+snowboarding snowmobile+spacewalk+steamboat+steamship+steed+stilts supertanker+trike+
tugboat+turbojet+turboprop+warplane+windsurf+windsurfing zeppelin+zipline
  `),
};

/** Does `word` (lower case) answer the topic? */
export const fitsTopic = (topic, word) => TOPICS[topic].words.has(word) || RARER[topic].has(word);
