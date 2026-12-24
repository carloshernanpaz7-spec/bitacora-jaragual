/* Configuración: tipos de sistema, comidas de las lombrices, especies y sinergia.
   Para agregar un tipo de sistema basta con sumarlo a J.TIPOS.
   Cada medida: [nombre, unidad, mínimo, máximo, qué hacer]. */
J.TIPOS = {
  Compost: [['Temperatura', '°C', 40, 70, 'Menos de 40: falta aire, nitrógeno o humedad. Más de 70: hay que airear.'], ['Humedad', '%'], ['Volteo', '']],
  Lombrices: [['Temperatura', '°C', 12, 25, 'Darles sombra o moverlas a un sitio más fresco.'], ['Humedad', '%'], ['Comida', ''], ['Abono sacado', 'kg']],
  Siembra: [['Plantas', ''], ['Riego', 'L'], ['Cosecha', 'kg']],
  Agua: [['Nivel', 'cm'], ['Lluvia', 'mm'], ['Caudal', 'L/min']],
  Animales: [['Cantidad', ''], ['Comida', 'kg'], ['Peso', 'kg']],
  Otro: [['Temperatura', '°C'], ['Cantidad', ''], ['Estado', '']],
};
J.ZONAS_COMPOST = [
  [40, 'Todavía no calienta', 'Falta aire, nitrógeno o humedad. Que se sienta como esponja escurrida.'],
  [55, 'Va bien, pero no sanitiza', 'Descompone rápido. Todavía no elimina patógenos de la cerdaza.'],
  [70.01, 'Está sanitizando', 'Anota cuántos días seguidos se mantiene. La referencia para pila aireada es 3 días.'],
  [Infinity, 'Demasiado caliente', 'Hay que airear: los microbios útiles empiezan a morir.'],
];
J.COMIDAS = [
  ['Pulpa de café', 'Sí', 'Que no esté caliente y en capas de máximo 4 cm. Es lo que recomienda Cenicafé.'],
  ['Pasto y hojas', 'Sí', 'En capas, con el estiércol o la broza.'],
  ['Banano o plátano', 'Después', 'Los estudios no coinciden. Más seguro: primero a la pila, y a las camas cuando esté descompuesto.'],
  ['Naranja agria', 'No', 'Cruda no es buena idea para ellas. Primero va a la pila caliente.'],
  ['Cerdaza', 'Después', 'Primero a la pila. Cuando haya pasado los 55 °C, a las camas.'],
];
/* especie: [color, radio en el plano, nota] */
J.ESPECIES = {
  'Huacatay': ['#fbc11a', 6.4, 'Acompaña al cherry para cuidar el cultivo.'], 'Albahaca': ['#2e8b57', 6.7, 'Va entre los San Marzano.'], 'Frijol': ['#8d6e63', 6.7, 'Trepa por el fondo.'],
  'Capuchina': ['#f57c00', 6.4, 'En las puntas, para cuidar el cultivo.'], 'Perejil': ['#7cb342', 6.4, 'Se corta por hojas.'], 'Cilantro': ['#c5e1a5', 6.4, 'Ciclo corto: sembrar por tandas.'],
  'Cebolla larga': ['#e8e4f5', 6.4, 'La pidió Johnny.'], 'Tomate cherry': ['#ee6c4d', 8.6, 'Criollo. Da más tiempo que el de salsa.'], 'Tomate San Marzano': ['#c62828', 10.9, 'Para salsa. Necesita tutor.'],
  'Uchuva': ['#7e57c2', 9.9, 'Una sola, en la esquina del fondo.'], 'Ruda (en la puerta)': ['#546e7a', 6.4, 'En matera, por fuera.'],
};
J.OTRAS_ESPECIES = ['#26a69a', '#ec407a', '#5c6bc0', '#9e9d24', '#a1887f'];
J.SINERGIA = [
  ['Pulpa de café', ['Cafetal', 'Lombrices', 'Abono', 'Almácigo de café'], 'Falta: un sitio con techo para guardar la pulpa.'],
  ['Cerdaza', ['Cerdaza', 'Pila a 55 °C', 'Lombrices', 'Frutales y huerta'], 'Falta: comprobar los 55 °C durante 3 días.'],
  ['Banano dañado', ['Platanera', 'Pila', 'Lombrices', 'Platanera'], 'Solo de matas sanas, para no mover enfermedades.'],
  ['Naranja agria', ['Frutales', 'Picarla', 'Pila', 'Suelo'], 'Falta: pesar cuánta cae por semana.'],
  ['Maleza', ['Desmalezar', 'Secar', 'Pie del café', 'Suelo húmedo'], 'Sirve ya: enero viene seco.'],
];
