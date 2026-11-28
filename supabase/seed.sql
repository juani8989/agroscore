-- =====================================================================
-- AgroScore · Datos de demo
-- 12 emprendedores ficticios con trayectoria, origen de fondos, solicitud
-- y plan de uso. Al final se calcula el score de cada solicitud.
-- (No tienen usuario: sólo los ve un usuario con rol banco.)
-- =====================================================================
do $$
declare
  r      jsonb;
  x      jsonb;
  e_id   uuid;
  p_id   uuid;
  s_id   uuid;
  i      int;
begin
  for r in select * from jsonb_array_elements($json$
  [
    {"nombre":"Martina Ferreyra","cuit":"27-31234567-4","provincia":"Córdoba","localidad":"Marcos Juárez","exp":12,"formacion":"Ing. Agrónoma (UNC)",
     "proyecto":"Ampliación de soja y maíz en 250 ha","actividad":"agricultura","ha":250,"riego":true,"seguro":true,
     "ingresos":180000000,"deudas":25000000,"capital":40000000,"proyeccion":260000000,
     "propuesta":"Sumar 100 ha arrendadas con siembra directa y agricultura de precisión; con el margen de dos campañas devuelvo el crédito.",
     "monto":70000000,"plazo":24,"destino":"Insumos y arrendamiento","estado":"en_revision",
     "antecedentes":[["2023/24","agricultura","exitoso",30000000,true],["2024/25","agricultura","exitoso",45000000,true]],
     "fondos":[["venta_cosecha","Venta de soja campaña 24/25",28000000,"verificado"],["ahorros","Plazo fijo",12000000,"con_comprobante"]],
     "plan":[["Semillas y fertilizantes",30000000],["Arrendamiento 100 ha",25000000],["Monitor de rendimiento",15000000]]},

    {"nombre":"Lucas Benítez","cuit":"20-38765432-1","provincia":"Buenos Aires","localidad":"Tandil","exp":6,"formacion":"Técnico agropecuario",
     "proyecto":"Tambo de 120 vacas con ordeñe robotizado","actividad":"tambo","ha":180,"riego":false,"seguro":true,
     "ingresos":95000000,"deudas":40000000,"capital":20000000,"proyeccion":140000000,
     "propuesta":"Pasar de 80 a 120 vacas en ordeñe y vender a usina láctea con contrato anual de precio.",
     "monto":60000000,"plazo":36,"destino":"Robot de ordeñe y vaquillonas","estado":"pendiente",
     "antecedentes":[["2024/25","tambo","regular",15000000,true]],
     "fondos":[["venta_hacienda","Venta de 30 novillos",14000000,"con_comprobante"],["ahorros","Ahorros familiares",6000000,"declarado"]],
     "plan":[["Robot de ordeñe",35000000],["Compra de 40 vaquillonas",20000000]]},

    {"nombre":"Sofía Quiroga","cuit":"27-40111222-3","provincia":"Mendoza","localidad":"Tunuyán","exp":3,"formacion":"Lic. en Enología",
     "proyecto":"Viñedo orgánico de altura","actividad":"frutihorticultura","ha":11,"riego":true,"seguro":false,
     "ingresos":12000000,"deudas":2000000,"capital":8000000,"proyeccion":30000000,
     "propuesta":"Certificar orgánico 11 ha de Malbec en Valle de Uco y vender uva a bodegas boutique con contrato a 3 años.",
     "monto":15000000,"plazo":24,"destino":"Certificación y malla antigranizo","estado":"pendiente",
     "antecedentes":[],
     "fondos":[["herencia","Sucesión de la finca familiar",5000000,"verificado"],["ahorros","Ahorros personales",3000000,"con_comprobante"]],
     "plan":[["Malla antigranizo",9000000],["Certificación orgánica",3000000],["Riego por goteo",3000000]]},

    {"nombre":"Ramiro Acosta","cuit":"","provincia":"Santa Fe","localidad":"Venado Tuerto","exp":1,"formacion":"",
     "proyecto":"Primera campaña de trigo","actividad":"agricultura","ha":60,"riego":false,"seguro":false,
     "ingresos":5000000,"deudas":4000000,"capital":1500000,"proyeccion":9000000,
     "propuesta":"Sembrar trigo.",
     "monto":12000000,"plazo":12,"destino":"Arranque","estado":"pendiente",
     "antecedentes":[],
     "fondos":[["otro","Aporte de un familiar",1500000,"declarado"]],
     "plan":[["Semilla",4000000]]},

    {"nombre":"Cooperativa Apícola del Litoral","cuit":"30-71234567-8","provincia":"Entre Ríos","localidad":"Gualeguaychú","exp":9,"formacion":"Capacitación INTA en apicultura",
     "proyecto":"Sala de extracción de miel habilitada para exportación","actividad":"apicultura","ha":null,"riego":false,"seguro":true,
     "ingresos":45000000,"deudas":8000000,"capital":18000000,"proyeccion":75000000,
     "propuesta":"Habilitar sala de extracción con SENASA para exportar miel fraccionada a Alemania sin intermediarios.",
     "monto":30000000,"plazo":36,"destino":"Sala de extracción y habilitación SENASA","estado":"en_revision",
     "antecedentes":[["2023/24","apicultura","exitoso",10000000,true],["2024/25","apicultura","regular",null,null]],
     "fondos":[["subsidio","Programa provincial de economías regionales",8000000,"verificado"],["socio_inversor","Aporte de socios",10000000,"con_comprobante"]],
     "plan":[["Obra civil sala",15000000],["Extractora y tanques",10000000],["Habilitación SENASA",5000000]]},

    {"nombre":"Joaquín Sosa","cuit":"20-35999888-7","provincia":"Salta","localidad":"Rosario de la Frontera","exp":15,"formacion":"",
     "proyecto":"Recría de terneros a pasto","actividad":"ganaderia","ha":800,"riego":false,"seguro":false,
     "ingresos":110000000,"deudas":90000000,"capital":10000000,"proyeccion":150000000,
     "propuesta":"Comprar 300 terneros de destete y recriarlos sobre pasturas megatérmicas para venderlos a feedlot.",
     "monto":80000000,"plazo":18,"destino":"Compra de terneros","estado":"pendiente",
     "antecedentes":[["2022/23","ganaderia","perdida",40000000,false],["2024/25","ganaderia","regular",20000000,true]],
     "fondos":[["venta_hacienda","Venta de vacas de refugo",10000000,"declarado"]],
     "plan":[["Compra de 300 terneros",70000000],["Sanidad y suplementación",10000000]]},

    {"nombre":"Valentina Ruiz","cuit":"27-42333444-5","provincia":"Buenos Aires","localidad":"La Plata","exp":4,"formacion":"Ing. Agrónoma (UNLP)",
     "proyecto":"Huerta hidropónica periurbana","actividad":"frutihorticultura","ha":3,"riego":true,"seguro":true,
     "ingresos":20000000,"deudas":3000000,"capital":9000000,"proyeccion":38000000,
     "propuesta":"Duplicar invernaderos hidropónicos de lechuga y rúcula para abastecer a dos cadenas de supermercados de La Plata.",
     "monto":18000000,"plazo":24,"destino":"Invernaderos","estado":"aprobada",
     "antecedentes":[["2024/25","frutihorticultura","exitoso",6000000,true]],
     "fondos":[["venta_cosecha","Ventas a verdulerías 2025",6000000,"verificado"],["ahorros","Ahorros",3000000,"verificado"]],
     "plan":[["2 invernaderos",12000000],["Sistema hidropónico",6000000]]},

    {"nombre":"Agro Datos SRL","cuit":"30-71888999-2","provincia":"Córdoba","localidad":"Río Cuarto","exp":5,"formacion":"Ing. en Sistemas + Ing. Agrónomo",
     "proyecto":"Sensores de humedad de suelo para contratistas","actividad":"agtech","ha":null,"riego":false,"seguro":false,
     "ingresos":30000000,"deudas":5000000,"capital":12000000,"proyeccion":70000000,
     "propuesta":"Fabricar 500 sensores IoT de humedad de suelo y venderlos por suscripción a contratistas rurales del sur de Córdoba.",
     "monto":25000000,"plazo":24,"destino":"Producción de sensores","estado":"pendiente",
     "antecedentes":[],
     "fondos":[["socio_inversor","Ronda ángel",10000000,"con_comprobante"],["ahorros","Ahorros de socios",2000000,"declarado"]],
     "plan":[["Componentes 500 sensores",15000000],["Desarrollo de plataforma",6000000],["Comercial",4000000]]},

    {"nombre":"Héctor Giménez","cuit":"20-25444555-6","provincia":"Chaco","localidad":"Charata","exp":25,"formacion":"",
     "proyecto":"Algodón y girasol en 400 ha","actividad":"agricultura","ha":400,"riego":false,"seguro":true,
     "ingresos":150000000,"deudas":60000000,"capital":30000000,"proyeccion":200000000,
     "propuesta":"Rotación algodón-girasol con semilla certificada y cosecha propia para bajar costos de contratista.",
     "monto":65000000,"plazo":24,"destino":"Cosechadora usada","estado":"info_requerida",
     "antecedentes":[["2021/22","agricultura","perdida",30000000,true],["2023/24","agricultura","exitoso",40000000,true]],
     "fondos":[["venta_cosecha","Venta de algodón",20000000,"con_comprobante"],["prestamo","Préstamo de cooperativa",10000000,"declarado"]],
     "plan":[["Cosechadora usada",55000000],["Puesta a punto",10000000]]},

    {"nombre":"Camila Torres","cuit":"27-39222111-0","provincia":"Neuquén","localidad":"Centenario","exp":7,"formacion":"Técnica en fruticultura",
     "proyecto":"Reconversión de manzanas a peras para exportación","actividad":"frutihorticultura","ha":25,"riego":true,"seguro":true,
     "ingresos":40000000,"deudas":10000000,"capital":15000000,"proyeccion":65000000,
     "propuesta":"Reconvertir 10 ha a pera Williams con destino a exportación vía empacadora local con contrato firmado.",
     "monto":28000000,"plazo":36,"destino":"Plantas y conducción","estado":"pendiente",
     "antecedentes":[["2023/24","frutihorticultura","regular",8000000,true],["2024/25","frutihorticultura","exitoso",null,null]],
     "fondos":[["venta_cosecha","Venta de manzana 2025",10000000,"verificado"],["ahorros","Ahorros",5000000,"con_comprobante"]],
     "plan":[["Plantas de pera",14000000],["Espaldera y conducción",9000000],["Mano de obra",5000000]]},

    {"nombre":"Pedro Maidana","cuit":"20-41555666-9","provincia":"Corrientes","localidad":"Mercedes","exp":2,"formacion":"",
     "proyecto":"Cría de búfalos","actividad":"ganaderia","ha":300,"riego":false,"seguro":false,
     "ingresos":8000000,"deudas":6000000,"capital":3000000,"proyeccion":20000000,
     "propuesta":"Arrancar un rodeo de 50 búfalas en campo bajo para producción de carne y, a futuro, leche para mozzarella.",
     "monto":35000000,"plazo":36,"destino":"Compra de vientres","estado":"pendiente",
     "antecedentes":[],
     "fondos":[["otro","Venta de un vehículo",3000000,"declarado"]],
     "plan":[["50 búfalas",30000000]]},

    {"nombre":"Forestal Misionera SA","cuit":"30-70555444-1","provincia":"Misiones","localidad":"Eldorado","exp":18,"formacion":"Ing. Forestal",
     "proyecto":"Plantación de pino con certificación FSC","actividad":"forestal","ha":500,"riego":false,"seguro":true,
     "ingresos":220000000,"deudas":30000000,"capital":60000000,"proyeccion":300000000,
     "propuesta":"Forestar 120 ha nuevas de pino taeda con certificación FSC y venta de bonos de carbono como ingreso complementario.",
     "monto":90000000,"plazo":48,"destino":"Plantines, preparación de suelo y certificación","estado":"en_revision",
     "antecedentes":[["2022/23","forestal","exitoso",50000000,true],["2024/25","forestal","exitoso",60000000,true]],
     "fondos":[["venta_cosecha","Venta de rollizos 2025",45000000,"verificado"],["ahorros","Reservas de la empresa",15000000,"verificado"]],
     "plan":[["Plantines",30000000],["Preparación de suelo",35000000],["Certificación FSC",10000000],["Mantenimiento año 1",15000000]]}
  ]
  $json$::jsonb)
  loop
    insert into public.emprendedores (nombre, cuit, provincia, localidad, anios_experiencia, formacion)
    values (r->>'nombre', nullif(r->>'cuit',''), r->>'provincia', r->>'localidad', (r->>'exp')::int, nullif(r->>'formacion',''))
    returning id into e_id;

    for x in select * from jsonb_array_elements(r->'antecedentes') loop
      insert into public.antecedentes (emprendedor_id, campania, actividad, resultado, credito_monto, credito_devuelto, estado_verificacion)
      values (e_id, x->>0, (x->>1)::public.actividad_agro, (x->>2)::public.resultado_campania,
              (x->>3)::numeric, (x->>4)::boolean, 'con_comprobante');
    end loop;

    insert into public.proyectos (emprendedor_id, nombre, actividad, hectareas, tiene_riego, tiene_seguro,
                                  ingresos_anuales, deudas_actuales, capital_propio, propuesta, proyeccion_ingresos)
    values (e_id, r->>'proyecto', (r->>'actividad')::public.actividad_agro, (r->>'ha')::numeric,
            (r->>'riego')::boolean, (r->>'seguro')::boolean, (r->>'ingresos')::numeric, (r->>'deudas')::numeric,
            (r->>'capital')::numeric, r->>'propuesta', (r->>'proyeccion')::numeric)
    returning id into p_id;

    for x in select * from jsonb_array_elements(r->'fondos') loop
      insert into public.origen_fondos (proyecto_id, fuente, descripcion, monto, estado_verificacion)
      values (p_id, (x->>0)::public.fuente_fondos, x->>1, (x->>2)::numeric, (x->>3)::public.estado_verificacion);
    end loop;

    insert into public.solicitudes (proyecto_id, monto, plazo_meses, destino, estado)
    values (p_id, (r->>'monto')::numeric, (r->>'plazo')::int, r->>'destino', (r->>'estado')::public.estado_solicitud)
    returning id into s_id;

    i := 0;
    for x in select * from jsonb_array_elements(r->'plan') loop
      i := i + 1;
      insert into public.plan_uso_fondos (solicitud_id, hito_orden, concepto, monto, fecha_estimada)
      values (s_id, i, x->>0, (x->>1)::numeric, current_date + (i * 60));
    end loop;

    perform public.calcular_score(s_id);
  end loop;
end $$;
