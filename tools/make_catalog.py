# Genera catalog.json: productos típicos de supermercado en Chile, por categoría,
# con marcas sugeridas (opcionales). No representa el surtido real de ninguna tienda.
import json, sys

C = {}
def cat(name, products, brands=()):
    C[name] = {"p": [p.strip() for p in products.split(";") if p.strip()], "b": list(brands)}

cat("Arroz y legumbres", """Arroz grado 1; Arroz grado 2; Arroz largo ancho; Arroz grano largo; Arroz integral; Arroz basmati; Arroz jazmín; Arroz arbóreo; Arroz para sushi; Arroz preparado;
Porotos negros; Porotos tórtola; Porotos coscorrón; Porotos hallados; Porotos granados; Porotos verdes; Lentejas; Lentejas 6 mm; Lentejas 4 mm; Lentejas rojas;
Garbanzos; Arvejas partidas; Quinoa; Chía; Linaza; Mote de trigo; Mote mei; Cuscús; Trigo burgol; Choclo en grano; Maní""",
    ["Tucapel", "Banquete", "Miraflores", "Wasil", "Líder", "Cuisine & Co", "Tottus"])
cat("Pastas y fideos", """Spaghetti n.º 5; Spaghetti n.º 3; Spaghettini; Tallarines; Tallarín n.º 87; Fettuccine; Corbatas; Espirales; Fideos tirabuzón; Rigatoni; Penne; Pluma;
Mostacholes; Coditos; Cabello de ángel; Fideos de sopa; Letras; Dedales; Quifaros; Lasaña; Canelones; Ravioles; Ñoquis; Fideos de arroz; Fideos de huevo; Pasta integral; Pasta sin gluten""",
    ["Carozzi", "Lucchetti", "Don Vittorio", "Talliani", "Barilla", "Líder", "Tottus"])
cat("Harinas y repostería", """Harina sin polvos; Harina con polvos; Harina integral; Harina de maíz; Maicena; Sémola; Polvos de hornear; Levadura; Bicarbonato; Azúcar; Azúcar flor; Azúcar rubia;
Endulzante; Stevia; Manjar; Leche condensada; Leche evaporada; Cacao amargo; Chips de chocolate; Esencia de vainilla; Gelatina; Flan; Postre de leche; Mezcla para queque; Mezcla para panqueques; Crema chantilly en polvo""",
    ["Selecta", "Iansa", "Nestlé", "Colún", "Soprole", "Royal", "Gourmet", "Ambrosoli", "Líder"])
cat("Aceites y aderezos", """Aceite vegetal; Aceite de maravilla; Aceite de oliva; Aceite de canola; Aceite de pepita de uva; Vinagre de vino; Vinagre de manzana; Aceto balsámico;
Mayonesa; Ketchup; Mostaza; Salsa de soya; Salsa inglesa; Salsa barbecue; Salsa de ajo; Salsa picante; Ají pebre; Merkén; Salsa de tomate; Puré de tomate; Pomarola; Tomate en cubos; Pasta de tomate""",
    ["Chef", "Belmont", "Natura", "Miraflores", "Hellmann's", "Kraft", "Carozzi", "Malloa", "Traverso", "Líder"])
cat("Condimentos", """Sal fina; Sal de mar; Pimienta; Orégano; Comino; Ajo en polvo; Paprika; Ají de color; Curry; Canela; Clavo de olor; Laurel; Romero; Albahaca; Perejil seco; Nuez moscada;
Caldo de pollo; Caldo de carne; Caldo de verduras; Sopa en sobre; Crema en sobre; Sazonador; Aliño completo""",
    ["Lobos", "Maggi", "Knorr", "Gourmet", "Marco Polo"])
cat("Conservas", """Atún en agua; Atún en aceite; Jurel; Sardinas; Choritos en lata; Machas en lata; Salmón en lata; Duraznos en conserva; Piña en conserva; Cóctel de frutas;
Choclo en lata; Arvejas en lata; Champiñones en lata; Palmitos; Aceitunas; Pepinillos; Porotos en lata; Garbanzos en lata; Pimentón en conserva""",
    ["Robinson Crusoe", "Van Camp's", "San José", "Wasil", "Líder", "Tottus"])
cat("Desayuno", """Café instantáneo; Café en grano; Café molido; Cápsulas de café; Té negro; Té verde; Infusión de hierbas; Manzanilla; Chocolate en polvo; Leche en polvo;
Avena; Avena instantánea; Cereal; Granola; Muesli; Mermelada; Miel; Mantequilla de maní; Nutella; Galletas de agua; Tostadas""",
    ["Nescafé", "Supremo", "Lipton", "Club", "Quaker", "Nestlé", "Kellogg's", "Watt's", "Costa"])
cat("Lácteos y huevos", """Leche entera; Leche semidescremada; Leche descremada; Leche sin lactosa; Leche cultivada; Leche chocolatada; Bebida de almendras; Bebida de avena; Bebida de soya;
Yogur; Yogur griego; Yogur batido; Yogur con cereal; Postre lácteo; Leche asada; Mantequilla; Margarina; Crema de leche; Queso gauda; Queso mantecoso; Queso chanco;
Queso laminado; Queso rallado; Queso parmesano; Queso fresco; Quesillo; Queso crema; Queso de cabra; Ricota; Mozzarella; Huevos; Huevos de campo""",
    ["Colún", "Soprole", "Loncoleche", "Surlat", "Nestlé", "Calo", "Quillayes", "Chevrita", "Líder", "Tottus"])
cat("Carnes", """Carne molida; Carne molida 5 % grasa; Posta negra; Posta rosada; Lomo vetado; Lomo liso; Asiento; Sobrecostilla; Punta de ganso; Plateada; Osobuco; Carne para cazuela; Carne para guiso; Carne para goulash;
Pollo entero; Pechuga de pollo; Filete de pollo; Trutro de pollo; Alitas de pollo; Pollo trozado; Pavo molido; Pechuga de pavo; Chuleta de cerdo; Lomito de cerdo; Costillar de cerdo; Pulpa de cerdo; Carne de cordero""",
    ["Ariztía", "Super Pollo", "Agrosuper", "Sopraval", "Super Cerdo", "Líder", "Tottus"])
cat("Pescados y mariscos", """Salmón; Merluza; Reineta; Congrio; Corvina; Atún fresco; Tilapia; Camarones; Choritos; Machas; Almejas; Locos; Pulpo; Calamar; Mezcla de mariscos; Surimi""",
    ["Camanchaca", "Friosur", "Líder"])
cat("Fiambres", """Jamón de pierna; Jamón de pavo; Jamonada; Mortadela; Salame; Longaniza; Vienesas; Chorizo; Tocino; Pate; Arrollado; Prieta""",
    ["San Jorge", "PF", "Llanquihue", "Receta del Abuelo", "Super Cerdo", "La Preferida"])
cat("Frutas", """Manzana; Plátano; Naranja; Mandarina; Limón; Pera; Uva; Durazno; Nectarín; Ciruela; Damasco; Cereza; Frutilla; Frambuesa; Arándano; Kiwi; Piña; Melón; Sandía; Palta; Mango; Papaya; Pomelo; Membrillo; Higo""")
cat("Verduras", """Tomate; Lechuga; Cebolla; Cebolla morada; Ajo; Papa; Zanahoria; Zapallo italiano; Zapallo; Pimentón rojo; Pimentón verde; Ají; Pepino; Brócoli; Coliflor; Repollo; Acelga; Espinaca;
Apio; Betarraga; Choclo; Porotos verdes; Habas; Champiñones; Cilantro; Perejil; Albahaca fresca; Ciboulette; Puerro; Rabanito; Camote; Berenjena; Rúcula""")
cat("Congelados", """Papas fritas congeladas; Verduras mixtas congeladas; Arvejas congeladas; Choclo congelado; Porotos verdes congelados; Espinaca congelada; Brócoli congelado; Frutillas congeladas; Frambuesas congeladas;
Berries congelados; Mango congelado; Pulpa de fruta; Hamburguesas; Nuggets de pollo; Empanadas congeladas; Pizza congelada; Lasaña congelada; Helado; Hielo""",
    ["Minuto Verde", "Frutos del Maipo", "McCain", "Super Pollo", "PF", "Savory", "Bresler", "Líder"])
cat("Panadería", """Pan marraqueta; Pan hallulla; Pan de molde; Pan integral; Pan pita; Pan de hamburguesa; Pan de hot dog; Tortillas; Pan rallado; Croissant; Queque; Bizcocho""",
    ["Ideal", "Castaño", "Bimbo", "Líder"])
cat("Galletas y snacks", """Galletas dulces; Galletas de soda; Galletas de chocolate; Galletas de vino; Obleas; Barras de cereal; Papas fritas; Ramitas; Suflés; Maní salado; Frutos secos; Pasas; Nachos; Cabritas; Chocolate; Bombones; Caramelos; Chicles""",
    ["Costa", "McKay", "Tritón", "Nestlé", "Lay's", "Evercrisp", "Marco Polo", "Ambrosoli", "Milka", "Trencito"])
cat("Bebidas", """Agua mineral; Agua con gas; Agua saborizada; Bebida cola; Bebida cola sin azúcar; Bebida de naranja; Bebida lima limón; Bebida de pomelo; Jugo de naranja; Jugo en caja; Néctar;
Jugo en polvo; Bebida isotónica; Bebida energética; Té helado; Cerveza; Vino tinto; Vino blanco; Espumante; Pisco""",
    ["Cachantún", "Vital", "Benedictino", "Coca-Cola", "Pepsi", "Bilz", "Pap", "Kem", "Fanta", "Sprite", "Watt's", "Andina", "Zuko", "Gatorade", "Red Bull"])
cat("Limpieza", """Detergente en polvo; Detergente líquido; Suavizante; Cloro; Lavaloza; Limpiador multiuso; Limpia vidrios; Desengrasante; Limpiador de baño; Cera para pisos; Esponjas; Paños de cocina;
Escobillas; Bolsas de basura; Toalla de papel; Servilletas; Papel aluminio; Film plástico; Bolsas herméticas; Desinfectante en aerosol; Pastillas para estanque; Insecticida""",
    ["OMO", "Ariel", "Drive", "Soft", "Clorinda", "Quix", "Virginia", "Lysoform", "Mr. Músculo", "Elite", "Nova", "Raid"])
cat("Higiene personal", """Papel higiénico; Pasta de dientes; Cepillo de dientes; Enjuague bucal; Hilo dental; Jabón; Jabón líquido; Shampoo; Acondicionador; Desodorante; Crema corporal; Protector solar;
Toallas higiénicas; Tampones; Pañales; Toallitas húmedas; Algodón; Cotonitos; Máquina de afeitar; Espuma de afeitar; Pañuelos desechables""",
    ["Confort", "Elite", "Noble", "Colgate", "Pepsodent", "Dove", "Lux", "Head & Shoulders", "Sedal", "Rexona", "Nivea", "Babysec", "Huggies", "Kotex", "Ladysoft"])
cat("Mascotas", """Alimento para perro; Alimento para perro cachorro; Alimento para gato; Alimento húmedo para gato; Alimento húmedo para perro; Arena para gato; Snacks para perro; Snacks para gato""",
    ["Master Dog", "Master Cat", "Champion Dog", "Dog Chow", "Cat Chow", "Pedigree", "Whiskas", "Purina"])
cat("Bebé", """Leche maternizada; Papilla; Compota; Colado; Cereal para bebé""", ["Nestlé", "Nido", "Gerber"])

out = {"cats": C}
n = sum(len(v["p"]) for v in C.values())
json.dump(out, open(sys.argv[1], "w"), ensure_ascii=False, separators=(",", ":"))
print("categorías", len(C), "productos", n)
