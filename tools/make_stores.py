# Genera stores.json: productos y marcas vistos en las páginas públicas de cada supermercado.
# Es una muestra (lo que se pudo leer), no el surtido completo, y se desactualiza con el tiempo.
# Formato de cada línea: "Producto | Marca"
import json, re, sys

UPD = "2026-12-23"
S = {}

def add(store, cat, text):
    for line in text.strip().splitlines():
        line = line.strip()
        if not line or "|" not in line: continue
        n, b = [x.strip() for x in line.split("|", 1)]
        # quitar la marca del nombre ("Leche Colun Entera" -> "Leche Entera")
        for w in [b] + ([b.replace("'", "")] if "'" in b else []):
            n = re.sub(r"\s*\b" + re.escape(w) + r"\b\s*", " ", n, flags=re.I)
        n = re.sub(r"\s+", " ", n).strip(" -")
        if n: S.setdefault(store, {}).setdefault((n.lower(), b.lower()), [n, b, cat])

J = "Jumbo"
add(J, "Lácteos y huevos", """
Leche Entera | Colun
Leche Descremada | Colun
Leche Semidescremada Sin Lactosa | Colun
Leche Entera Sin Lactosa | Colun
Leche Descremada Sin Lactosa | Colun
Leche Semidescremada Chocolate | Colun
Leche Semidescremada Vainilla | Colun
Leche Entera Natural | Soprole
Leche Semidescremada Natural | Soprole
Leche Descremada Natural | Soprole
Leche Sin Lactosa Descremada | Soprole
Leche Sin Lactosa Chocolate | Soprole
Leche Semidescremada Chocolate | Soprole
Leche Semidescremada Frutilla | Soprole
Leche Chocolate En Simple | Soprole
Leche Proteína Natural | Soprole
Leche Proteína Chocolate | Soprole
Leche Proteína Vainilla | Soprole
Leche Cultivada Proteína Frutilla | Soprole
Leche Cultivada Sin Lactosa Frutilla | Soprole
Leche Entera | Loncoleche
Leche Semidescremada | Loncoleche
Leche Descremada | Loncoleche
Leche Entera Sin Lactosa | Loncoleche
Leche Semidescremada Sin Lactosa | Loncoleche
Leche Descremada Sin Lactosa | Loncoleche
Leche Semidescremada Sin Lactosa | Surlat
Leche Descremada Whey Protein | Surlat
Leche en Polvo Descremada | Svelty
Yogurt Batido Frutilla | Soprole
Yogurt Batido Vainilla | Soprole
Yogurt Batido Damasco | Soprole
Yogurt Batido Frambuesa | Soprole
Yogurt Sin Lactosa Frutilla | Soprole
Yogurt Sin Lactosa Vainilla | Soprole
Yogurt Natural Aflanado | Soprole
Yogurt Proteína Natural | Soprole
Yogurt Proteína Frutilla | Soprole
Yogurt Protein Power Natural | Soprole
Yogurt con Cereal 1+1 Zucaritas | Soprole
Yogurt con Cereal 1+1 Choco Krispis | Soprole
Yogurt Batifrut Trozos Frutilla | Soprole
Yogurt Gold | Soprole
Yogurt Kéfir | Soprole
Bebida Láctea Kéfir Berries | Soprole
Probiótico Uno Frutilla | Soprole
Yogurt Batido Vainilla | Colun
Yogurt Batido Frutilla | Colun
Yogurt Batido Damasco | Colun
Yogurt Batido Piña | Colun
Yogurt Batido Frutos del Sur | Colun
Yogurt Origen Frutilla | Colun
Yogurt Origen Vainilla | Colun
Yogurt Protein Plus | Colun
Yogurt Natural 0% Grasa Sin Lactosa | Colun
Yogurt Proteína Natural Endulzado | Loncoleche
Yogurt Batido Sin Lactosa Vainilla | Loncoleche
Yogurt Batido Light & Free Natural | Danone
Yogurt Goodnes Protein | Nestlé
Bebida Láctea Yogu Yogu Frutilla | Yogu - Yogu
Postre Chandelle Chocolate | Nestlé
Postre Chandelle Manjar | Nestlé
Petit Suisse Chiquitín Frutilla | Nestlé
Postre Arroz con Leche | Soprole
Flan Vainilla | Soprole
Postre Manjarate | Soprole
Mantequilla con Sal | Colun
Mantequilla Sin Sal | Colun
Mantequilla con Sal | Soprole
Mantequilla Quilque | Soprole
Mantequilla con Sal | Président
Mantequilla Artesanal | Futaleufú
Jalea Guinda | Colun
""")
add(J, "Congelados", """
Choclo Congelado en Grano | Cuisine & Co
Choclo Congelado 100% Natural | Minuto Verde
Choclo Tierno | La Crianza
Pasta de Choclo | Minuto Verde
Porotos Verdes Congelados | Cuisine & Co
Porotos Verdes | Frutos del Maipo
Porotos Granados | Minuto Verde
Arvejas | Minuto Verde
Arvejas | Cuisine & Co
Arvejas Tiernas | La Crianza
Habas Congeladas | Cuisine & Co
Habas Peladas | Minuto Verde
Espinaca | Minuto Verde
Zapallo en Cubos | Minuto Verde
Espárragos Congelados | La Crianza
Primavera de Verduras | Minuto Verde
Salteado Chapsui | Minuto Verde
Mix de Pimentones | Frutos del Maipo
Cebolla Picada Congelada | Cuisine & Co
Sofrito | Frutos del Maipo
Sofrito con Ajo | Minuto Verde
Papas Prefritas | Frutos del Maipo
Papas Pre Fritas | Cuisine & Co
Papas Duquesas | Frutos del Maipo
Papas Rústicas | Cuisine & Co
Papas Gajo | Minuto Verde
Mango Congelado | Cuisine & Co
Mix Berries Congelado | Cuisine & Co
Moras Congeladas | Cuisine & Co
Arándano Congelado | Frozt
Mix de Frutos Rojos Congelados | Frozt
Hamburguesa de Vacuno | La Crianza
Hamburguesa de Vacuno Light | La Crianza
Hamburguesa de Vacuno | Receta del Abuelo
Nuggets de Pollo | La Crianza
Suprema de Pollo Apanada | La Crianza
Mozzarella Sticks Congelados | Cuisine & Co
Empanada Mediana Queso | Cuisine & Co
Pizza Italiana Roma | Cuisine & Co
Churros Clásicos | Cuisine & Co
Helado Vainilla Sin Azúcar | Savory
Helado Mini Kriko | Savory
Helado Crocanty | Savory
Helado Magnum Mini | Magnum
Helado Crema Americana | Jumbo
""")
add(J, "Carnes", """
Pechuga de Pollo Entera | Super Pollo
Pechuga Deshuesada de Pollo | Super Pollo
Filetitos de Pollo | Super Pollo
Tuto Corto | Super Pollo
Tuto Largo | Super Pollo
Trutro Largo | Don Pollo
Pollo Entero | Ariztía
Pechuga de Pollo Deshuesada | Canto del Gallo
Costillar Chileno | Super Cerdo
Costillar Acaramelado | Super Cerdo
Baby Back Ribs | Super Cerdo
Lomo Centro de Cerdo | Super Cerdo
Malaya de Cerdo | Super Cerdo
Cubos de Cerdo Pulpa Congelada | Super Cerdo
Carne Molida Vacuno 4% Grasa | Cuisine & Co
Carne Molida Vacuno 7% Grasa | Cuisine & Co
Carne Molida Vacuno 10% Grasa | Cuisine & Co
Bistec Posta Rosada | Cuisine & Co
Bistec Lomo Liso | Cuisine & Co
Escalopa Posta Negra | Cuisine & Co
Osobuco | Cuisine & Co
Asado de Tira | Cuisine & Co
Lomo Vetado al Vacío | Carnicería Propia
Lomo Liso al Vacío | Carnicería Propia
Asiento al Vacío | Carnicería Propia
Sobrecostilla al Vacío | Carnicería Propia
Plateada al Vacío | Carnicería Propia
Tapapecho al Vacío | Carnicería Propia
Tapabarriga al Vacío | Carnicería Propia
Ganso al Vacío | Carnicería Propia
Choclillo al Vacío | Carnicería Propia
Huachalomo al Vacío | Carnicería Propia
Punta Paleta al Vacío | Carnicería Propia
Filete al Vacío | Carnicería Propia
Tártaro 3% Grasa | Carnicería Propia
""")
add(J, "Pescados y mariscos", """
Salmón Porciones | Aqua
Salmón Filete | Aqua
Salmón Filete Fresco | Pescadería Jumbo
Atún Congelado | Cuisine & Co
Salmón Ahumado | Cuisine & Co
Camarón Cocido Sin Cáscara | Cuisine & Co
Camarón Crudo Sin Cáscara | Cuisine & Co
Merluza Filete Apanadas | El Golfo
Pulpo Entero | Pescadería Jumbo
Jibia Filete | Pescadería Jumbo
""")
add(J, "Fiambres", """
Jamón Pierna Acaramelado | Jumbo Artesanal
Jamón Planchado | Jumbo Artesanal
Pechuga Pavo Ahumada | Jumbo Artesanal
Tocino Al Vacío | Jumbo Artesanal
Jamón Colonial | PF
Jamón Pierna Acaramelado | PF
Salame Italiano | PF
Pechuga de Pavo Asada | Sopraval
Pechuga de Pavo Cocida | Sopraval
Jamón Acaramelado | Super Cerdo
Salchicha Sureña | Llanquihue
Mortadela Breslauer | Llanquihue
Paté de Cerdo | Llanquihue
Jamón Serrano Reserva | Cuisine & Co
Queso Gauda Laminado | Colun
Queso Reggianito Rallado | Colun
Queso Gauda Laminado | Soprole
Queso Mantecoso Quilque Laminado | Soprole
Queso Mantecoso Laminado | Los Tilos
Queso Camembert | Los Tilos
Queso Mantecoso Laminado | Las Parcelas de Valdivia
Queso Mozzarella | Santa Rosa
Queso Azul | Santa Rosa
Queso Camembert | Los Alpes
Queso Cabra Mild | Hommage
""")
add(J, "Despensa", """
Arroz Grado 1 Grano Largo y Ancho | Miraflores
Arroz Grado 2 Blue Grano Largo y Delgado | Tucapel
Arroz Basmati | Tucapel
Arroz Grado 1 Grano Largo y Delgado | Cuisine & Co
Arroz Grado 1 Premium | Banquete
Arroz Preparado Chaufan | Miraflores
Azúcar Blanca | Iansa
Azúcar Rubia | Iansa
Azúcar Blanca Granulada | Cuisine & Co
Harina Sin Polvos de Hornear | Selecta
Harina con Polvos de Hornear | Selecta
Spaghetti N°5 Al Huevo | Talliani
Espirales Al Huevo | Talliani
Tallarín N°77 | Talliani
Pasta Spaghetti N°5 | Carozzi
Pasta Tallarín N°87 | Carozzi
Pasta Corbata N°80 | Carozzi
Pasta Spaghetti N°5 | Trattoria
Spaghetti N°5 | Lucchetti
Spaghetti N°5 | Barilla
Pasta Spaghetti | La Molisana
Fusilli 100% Trigo Duro | Cuisine & Co
Salsa de Tomate | Pomarola
Salsa de Tomate Toscana Boloñesa | Carozzi
Pesto Genovese | Barilla
Atún Lomitos en Agua | Cuisine & Co
Atún Lomitos en Agua | Robinson Crusoe
Atún Lomitos en Aceite | Van Camp's
Atún Lomitos en Agua | Angelmo
Choritos en Aceite | San José
Palmitos Enteros | Cuisine & Co
Palmitos Enteros | Esmeralda
Choclo Dulce | Cuisine & Co
Arvejas | Cuisine & Co
Lentejas | Cuisine & Co
Porotos Negros | Wasil
Garbanzos | Wasil
Carbonada | Wasil
Crema de Zapallo | Wasil
Tomates Enteros Pelados | Esmeralda
Champiñones Laminados | Cuisine & Co
Compota Mifrut Manzana | Vivo
Compota Multifruta | Watt's
Crema de Leche | Colun
Crema de Leche | Nestlé
Crema de Leche Larga Vida | Soprole
Crema Sin Lactosa | Loncoleche
Leche Condensada | Nestlé
Mayonesa Supreme | Hellmann's
Caldo en Polvo Gallina | Maggi
Caldo en Polvo Verduras | Maggi
Sopa Para Uno Consomé de Pollo | Maggi
Aceite de Pepita de Uva | Chef
Cereal Chocapic | Chocapic
Cereal Milo | Milo
Cereal Line Integral | Vivo
Café Helado | Nescafé
""")
add(J, "Frutas y verduras", """
Manzana Verde | Frutas y Verduras Propias
Manzana Fuji | Frutas y Verduras Propias
Manzana Pink Lady | Frutas y Verduras Propias
Pera Packham's | Frutas y Verduras Propias
Plátano | Frutas y Verduras Propias
Limón | Frutas y Verduras Propias
Naranja | Frutas y Verduras Propias
Mandarina | Frutas y Verduras Propias
Palta Hass | Frutas y Verduras Propias
Durazno | Frutas y Verduras Propias
Nectarín | Frutas y Verduras Propias
Frutilla | Frutas y Verduras Propias
Arándano | Frutas y Verduras Propias
Cereza | Frutas y Verduras Propias
Uva Verde | Frutas y Verduras Propias
Kiwi | Frutas y Verduras Propias
Mango | Frutas y Verduras Propias
Piña | Frutas y Verduras Propias
Tomate Larga Vida | Frutas y Verduras Propias
Tomate Cherry | Frutas y Verduras Propias
Papa | Frutas y Verduras Propias
Zanahoria | Frutas y Verduras Propias
Cebolla | Frutas y Verduras Propias
Cebolla Morada | Frutas y Verduras Propias
Pepino Ensalada | Frutas y Verduras Propias
Champiñón | Frutas y Verduras Propias
Pimiento Rojo | Frutas y Verduras Propias
Pimiento Verde | Frutas y Verduras Propias
Zapallo Italiano | Frutas y Verduras Propias
Brócoli | Frutas y Verduras Propias
Lechuga Española | Frutas y Verduras Propias
Lechuga Costina | Frutas y Verduras Propias
Cilantro | Frutas y Verduras Propias
Cebollín | Frutas y Verduras Propias
Ají Verde | Frutas y Verduras Propias
Lechuga Hidropónica | Pura Hoja
Naranja Jugo | Sofruco
Papas Mixtas | Huertos del Ranco
Espinaca Baby | Dole
Rúcula Baby | Dole
Ensalada Coleslaw | Dole
Zanahoria Corte Juliana | Dole
Maní Tostado Sin Sal | Tribu
Huesillos | Alto La Cruz
""")
add(J, "Panadería", """
Pan Molde Blanco | Ideal
Pan Molde Blanco XL | Ideal
Pan Molde Cero Cero Blanco | Ideal
Pan Molde Blanco | Castaño
Pan Molde Integral XL | Castaño
Pan Molde Multigrano | Fuchs
Pan Molde Linaza Chia | Fuchs
Pan Molde Perfecto | Kingsbury
Pan Molde Blanco XL | Pierre
Pan Molde Miga Blanco | La Selecta
Pan Molde Blanco | Bauducco
Pan Molde Blanco XL | Cuisine & Co
Pan Pita Blanco | Ideal
Pan Molde Blanco Sin Gluten | NoGlut
""")
add(J, "Bebidas", """
Bebida Original | Coca-Cola
Bebida Zero | Coca-Cola
Bebida Light | Coca-Cola
Bebida | Pepsi
Bebida Zero | Pepsi
Bebida | Bilz
Bebida | Pap
Bebida | Kem
Bebida | Limón Soda
Bebida | Sprite
Bebida Sin Azúcar | Fanta
Bebida | 7UP
Bebida Ginger Ale | Canada Dry
Bebida | Crush
Agua Sin Gas | Benedictino
Agua Gasificada | Benedictino
Agua Saborizada Pomelo Menta | Benedictino
Agua Mineral Sin Gas | Cachantun
Agua Mineral Gasificada | Cachantun
Agua Mineral Sin Gas | Vital
Agua Mineral Gasificada | Vital
Agua Purificada Sin Gas | Cuisine & Co
Agua Saborizada | Mas
Agua Mineral | Summus
Agua Sin Gas | Manantial
Néctar Naranja | Watt's
Néctar Durazno | Watt's
Néctar | Zuko
Jugo en Polvo | Zuko
Jugo en Polvo | Sprim
Néctar Durazno | Del Valle
Jugo Manzana | Afe
Jugo Manzana | Pfanner
Ice Tea Durazno | Lipton
Bebida Isotónica | Gatorade
""")
add(J, "Galletas y snacks", """
Chocolate de Leche | Trencito
Chocolate | Milka
Chocolate de Leche | Costa
Chocolates Rolls | Costa
Galletas Agua Line | Costa
Galletas Limón | Mckay
Galletas Vino | Mckay
Galletas Oblea Alteza | Mckay
Galletas | Oreo
Galletas Saladas | Club Social
Galletas Cracker | Selz
Galletas de Arroz | Tucapel
Papas Fritas Corte Americano | Lay's
Papas Fritas Rústicas | Marco Polo
Papas Fritas | Pringles
Tortillas | Tostitos
Detodito | Evercrisp
Gomitas Frugelé | Ambrosoli
Calugas Suny | Ambrosoli
Frutos Secos Nuts y Semillas | Vivo
Maní Japonés | Kazai
""")
add(J, "Limpieza", """
Detergente Líquido | Home Care
Detergente Líquido | OMO
Detergente Líquido | Ariel
Detergente Cápsulas Pods | Ariel
Detergente Líquido | Drive
Suavizante | Downy
Suavizante | Soft
Suavizante | Comfort
Suavizante | Fuzol
Cloro Gel | Clorox
Cloro | Clorinda
Cloro Concentrado | Home Care
Lavaloza Limón | Quix
Lavalozas Bio Concentrado | Home Care
Limpiador Crema | Cif
Limpiador de Pisos | Poett
Limpiapisos | Adclean
Limpiador Multiuso | Home Care
Quitamanchas | Vanish
Toallas Húmedas Desinfectante | Virutex
Esponja Antibacterial | Virutex
Bolsa de Basura | Virutex
Bolsa de Basura | Home Care
Toalla de Papel | Nova
Toalla de Papel | Home Care
Servilletas | Elite
Papel Higiénico | Elite
Papel Higiénico | Confort
Papel Higiénico | Scott
Insecticida | Killer
Guantes Multiuso | Home Care
""")
add(J, "Higiene personal", """
Pasta Dental Total | Colgate
Pasta Dental Luminous White | Colgate
Enjuague Bucal | Colgate
Pasta Dental Sensitive | Pepsodent
Pasta Dental | Aquafresh
Pasta Dental | Sensodyne
Shampoo | Dove
Shampoo | Elvive
Shampoo | Herbal Essences
Shampoo | Sedal
Shampoo | Dazz
Acondicionador | Pantene
Desodorante Spray | Nivea
Desodorante Spray | Rexona
Desodorante Spray | Dove
Jabón Líquido | Elite
Pañuelos Faciales | Family Care
Pañales | Huggies
Pañales | Babysec
""")
add(J, "Mascotas", """
Alimento Perro Adulto | Master Dog
Alimento Perro Adulto | Champion Dog
Alimento Perro Adulto | Pedigree
Alimento Perro Cachorro | Pedigree
Alimento Húmedo Perro | Pedigree
Snack Perro Dentastix | Pedigree
Alimento Perro Adulto | Cannes
Alimento Perro Adulto | Sabrokan
Alimento Perro Adulto | Dog Chow
Alimento Perro | Amity
Alimento Gato Adulto | Cat Chow
Alimento Gato Adulto | Whiskas
Alimento Húmedo Gato | Whiskas
Alimento Gato Adulto | Master Cat
Alimento Gato Adulto | Champion Cat
Alimento Húmedo Gato | Fancy Feast
Snack Gato | Churu
Arena Sanitaria Aglutinante | Pet's Fun
""")

L = "Líder"   # super.lider.cl bloquea la lectura automática: solo lo visible en resultados de búsqueda
add(L, "Despensa", """
Arroz Grado 1 Grano Largo | Miraflores
Arroz Grado 1 Grano Largo Pregraneado | Miraflores
Arroz Grado 1 Grano Largo | La Romana
Arroz Extra Fino Grado 2 | Tucapel
Arroz Grado 2 Largo Ancho | Banquete
Arroz Preparado Champiñón | Tucapel
Arroz Preparado Champiñón | Miraflores
Arroz Salvaje y Porotos Rojos | Iansa Agro
Palmitos Corte Spaghetti | Lider
Mayonesa Regular | Hungry Bros
""")
add(L, "Lácteos y huevos", """
Yoghurt Batido Frutilla | Lider
Yoghurt Batido Vainilla | Lider
Leche Sin Lactosa Proteínas | Surlat
Leche Entera Proteína A2 | Colun
Leche Entera De Cabra | Ecoterra
Bebida Vegetal NotMilk | Notco
Leche en Polvo | Nido
""")

out = {"upd": UPD, "s": {k: list(v.values()) for k, v in S.items()}}
json.dump(out, open(sys.argv[1], "w"), ensure_ascii=False, separators=(",", ":"))
for k, v in S.items():
    print(k, len(v), "productos,", len({x[1] for x in v.values()}), "marcas")
