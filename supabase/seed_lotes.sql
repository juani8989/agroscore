-- =====================================================================
-- AgroScore · Lotes de demo (correr después de seed.sql y de la
-- migración 20261128150000_lotes.sql). Idempotente: borra y recrea los
-- lotes de los proyectos de demo y recalcula los scores.
--
-- La Esperanza, Finca Valle de Uco y Estero San Juan tienen el contorno real de un
-- potrero trazado sobre imagen satelital. El resto son rectángulos aproximados del
-- tamaño declarado, centrados cerca de la localidad. Sirven para la demo y para probar el
-- análisis satelital; no son parcelas catastrales reales.
-- Cooperativa Apícola y Agro Datos no tienen tierra: no llevan lotes.
-- =====================================================================
do $$
declare
  x      jsonb;
  p_id   uuid;
  v_lat  numeric; v_lng numeric;
  v_ha   numeric;
  v_dlat numeric; v_dlng numeric;   -- medio lado en grados
  v_lado numeric;                   -- lado en metros
  v_poli jsonb;
begin
  create temp table if not exists lotes_vistos (nombre text) on commit drop;

  -- [proyecto, nombre lote, ha, tenencia, contrato_hasta, uso, localidad, provincia, lat, lng, IP, riesgo, verificacion, con_poligono, (opcional) contorno real [[lng,lat],...]]
  for x in select * from jsonb_array_elements($json$
  [
    ["Ampliación de soja y maíz en 250 ha","La Esperanza",120,"propio",null,"Soja 1ra / maíz","Marcos Juárez","Córdoba",-32.6661,-62.0504,85,"bajo","verificado",true,[[-62.054286,-32.659935],[-62.04433,-32.661612],[-62.045703,-32.672305],[-62.056483,-32.670802],[-62.054286,-32.659935]]],
    ["Ampliación de soja y maíz en 250 ha","Arrendado Ruta 9",130,"arrendado","2029-06-30","Maíz tardío","Marcos Juárez","Córdoba",-32.67,-62.056,80,"bajo","con_comprobante",true],

    ["Tambo de 120 vacas con ordeñe robotizado","Tambo La Ñata",120,"propio",null,"Pastura base alfalfa","Tandil","Buenos Aires",-37.265,-59.195,70,"medio","verificado",true],
    ["Tambo de 120 vacas con ordeñe robotizado","Potrero arrendado",60,"arrendado","2027-03-31","Verdeo de invierno","Tandil","Buenos Aires",-37.272,-59.182,60,"medio","declarado",true],

    ["Viñedo orgánico de altura","Finca familiar Valle de Uco",11,"propio",null,"Malbec en espaldera","Tunuyán","Mendoza",-33.5873,-69.1158,55,"medio","verificado",true,[[-69.119029,-33.585905],[-69.115888,-33.586535],[-69.115527,-33.586921],[-69.114171,-33.586978],[-69.112798,-33.586649],[-69.112575,-33.587593],[-69.119029,-33.588751],[-69.119029,-33.585905]]],

    ["Primera campaña de trigo","Campo de un familiar",60,"comodato",null,"Rastrojo de soja","Venado Tuerto","Santa Fe",-33.73,-61.94,75,"medio","declarado",false],

    ["Recría de terneros a pasto","Monte y pastura",800,"arrendado","2027-06-30","Gatton panic","Rosario de la Frontera","Salta",-25.82,-64.93,35,"alto","declarado",true],

    ["Huerta hidropónica periurbana","Quinta periurbana",3,"arrendado","2030-12-31","Hortalizas de hoja","La Plata","Buenos Aires",-34.96,-58.07,60,"medio","con_comprobante",true],

    ["Algodón y girasol en 400 ha","El Quebracho",250,"propio",null,"Algodón","Charata","Chaco",-27.2,-61.23,60,"alto","verificado",true],
    ["Algodón y girasol en 400 ha","Lote Girasol",150,"arrendado","2027-06-30","Girasol","Charata","Chaco",-27.21,-61.21,55,"alto","con_comprobante",true],

    ["Reconversión de manzanas a peras para exportación","Chacra Centenario",25,"propio",null,"Manzana Red Delicious (en reconversión)","Centenario","Neuquén",-38.81,-68.15,65,"bajo","verificado",true],

    ["Cría de búfalos","Estero San Juan",300,"arrendado","2026-12-31","Pastizal natural / bañado","Mercedes","Corrientes",-29.2248,-58.0343,25,"alto","declarado",true,[[-58.047486,-29.217759],[-58.035127,-29.21668],[-58.021119,-29.230822],[-58.032517,-29.231182],[-58.04213,-29.23286],[-58.04474,-29.229864],[-58.045907,-29.223871],[-58.047486,-29.217759]]],

    ["Plantación de pino con certificación FSC","Lote 14",380,"propio",null,"Pino taeda (8 años)","Eldorado","Misiones",-26.39,-54.59,70,"bajo","verificado",true],
    ["Plantación de pino con certificación FSC","Lote nuevo forestación",120,"propio",null,"Campo limpio para forestar","Eldorado","Misiones",-26.405,-54.575,65,"bajo","con_comprobante",true]
  ]
  $json$::jsonb)
  loop
    -- Primera vez que aparece el proyecto: limpiar sus lotes anteriores
    if not exists (select 1 from pg_temp.lotes_vistos where nombre = x->>0) then
      insert into pg_temp.lotes_vistos values (x->>0);
      delete from public.lotes where proyecto_id in (select id from public.proyectos where nombre = x->>0);
    end if;

    select id into p_id from public.proyectos where nombre = x->>0 limit 1;
    if p_id is null then
      raise notice 'Proyecto % no encontrado, se saltea', x->>0;
      continue;
    end if;

    v_ha  := (x->>2)::numeric;
    v_lat := (x->>8)::numeric;
    v_lng := (x->>9)::numeric;

    v_poli := null;
    if x->14 is not null then
      -- Contorno real trazado sobre imagen satelital
      v_poli := jsonb_build_object('type', 'Polygon', 'coordinates', jsonb_build_array(x->14));
    elsif (x->>13)::boolean then
      v_lado := sqrt(v_ha * 10000);
      v_dlat := (v_lado / 2) / 111320.0;
      v_dlng := (v_lado / 2) / (111320.0 * cos(radians(v_lat)));
      v_poli := jsonb_build_object(
        'type', 'Polygon',
        'coordinates', jsonb_build_array(jsonb_build_array(
          jsonb_build_array(round(v_lng - v_dlng, 6), round(v_lat - v_dlat, 6)),
          jsonb_build_array(round(v_lng + v_dlng, 6), round(v_lat - v_dlat, 6)),
          jsonb_build_array(round(v_lng + v_dlng, 6), round(v_lat + v_dlat, 6)),
          jsonb_build_array(round(v_lng - v_dlng, 6), round(v_lat + v_dlat, 6)),
          jsonb_build_array(round(v_lng - v_dlng, 6), round(v_lat - v_dlat, 6))
        ))
      );
    end if;

    insert into public.lotes (proyecto_id, nombre, hectareas, tenencia, contrato_hasta, uso_actual, localidad, provincia,
                              lat, lng, poligono, indice_productivo, riesgo_hidrico, estado_verificacion)
    values (p_id, x->>1, v_ha, (x->>3)::public.tenencia_lote, (x->>4)::date, x->>5, x->>6, x->>7,
            v_lat, v_lng, v_poli, (x->>10)::int, (x->>11)::public.riesgo_hidrico, (x->>12)::public.estado_verificacion);
  end loop;

  -- Recalcular todos los scores con los lotes cargados
  perform public.calcular_score(id) from public.solicitudes;
end $$;
