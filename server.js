
const express = require("express");
const { MongoClient } = require("mongodb");
require("dotenv").config();

const app = express();

app.use(express.json());
app.use(express.static("public"));

const client = new MongoClient(process.env.MONGODB_URI);

let clientes;
let repartidores;
let envios;
let pagos;
let rutas;

const PORT = process.env.PORT || 3000;

function numero(valor) {
    return Number(valor);
}

function validarNumero(valor) {
    return Number.isFinite(valor);
}

function validarObjeto(valor) {
    return valor !== null &&
        typeof valor === "object" &&
        !Array.isArray(valor);
}

function validarId(valor) {
    return Number.isInteger(numero(valor)) && numero(valor) > 0;
}

function responderError(res, error, mensaje) {
    console.error(mensaje, error);
    res.status(500).json({ error: mensaje });
}

async function generarId(coleccion, inicio) {
    const ultimo = await coleccion.findOne(
        {},
        { sort: { _id: -1 }, projection: { _id: 1 } }
    );

    return ultimo ? Math.max(inicio, ultimo._id + 1) : inicio;
}

async function iniciarServidor() {
    try {
        await client.connect();

        const db = client.db(process.env.DB_NAME);

        clientes = db.collection("clientes");
        repartidores = db.collection("repartidores");
        envios = db.collection("envios");
        pagos = db.collection("pagos");
        rutas = db.collection("rutas");

        console.log("Conectado a MongoDB Atlas");
        console.log("Base de datos:", process.env.DB_NAME);

        app.listen(PORT, "0.0.0.0", () => {
            console.log(`Servidor ejecutándose en puerto ${PORT}`);
        });

    } catch (error) {
        console.error("Error de conexión:", error);
        process.exit(1);
    }
}

// =====================================
// RUTA DE PRUEBA
// =====================================

app.get("/api", (req, res) => {
    res.json({
        mensaje: "API RapidExpress funcionando correctamente"
    });
});

// =====================================
// CRUD DE CLIENTES
// =====================================

// CONSULTAR CLIENTES

app.get("/api/clientes", async (req, res) => {
    try {
        const datos = await clientes.find({}).sort({ _id: 1 }).toArray();
        res.json(datos);
    } catch (error) {
        responderError(res, error, "Error al consultar clientes");
    }
});

// REGISTRAR CLIENTE

app.post("/api/clientes", async (req, res) => {
    try {
        const { nombre_completo, DUI, telefono, correo, direccion } = req.body;

        if (!nombre_completo || !DUI || !telefono ||
            !correo || !validarObjeto(direccion) ||
            !direccion.departamento || !direccion.municipio) {
            return res.status(400).json({
                error: "Complete todos los datos del cliente"
            });
        }

        const existe = await clientes.findOne({ DUI });

        if (existe) {
            return res.status(409).json({
                error: "Ya existe un cliente con ese DUI"
            });
        }

        const id = await generarId(clientes, 101);

        const nuevoCliente = {
            _id: id,
            nombre_completo,
            DUI,
            telefono,
            correo,
            direccion,
            auditoria: {
                fecha_creacion: new Date(),
                usuario_creacion: "admin",
                modificaciones: []
            }
        };

        await clientes.insertOne(nuevoCliente);

        res.status(201).json({
            mensaje: "Cliente registrado correctamente",
            cliente: nuevoCliente
        });

    } catch (error) {
        responderError(res, error, "Error al registrar cliente");
    }
});

// ACTUALIZAR CLIENTE

app.put("/api/clientes/:id", async (req, res) => {
    try {
        const id = numero(req.params.id);

        if (!validarId(id)) {
            return res.status(400).json({ error: "ID inválido" });
        }

        const { nombre_completo, DUI, telefono, correo, direccion } = req.body;

        if (!nombre_completo || !DUI || !telefono ||
            !correo || !validarObjeto(direccion) ||
            !direccion.departamento || !direccion.municipio) {
            return res.status(400).json({
                error: "Complete todos los datos del cliente"
            });
        }

        const existe = await clientes.findOne({
            DUI,
            _id: { $ne: id }
        });

        if (existe) {
            return res.status(409).json({
                error: "El DUI ya pertenece a otro cliente"
            });
        }

        const resultado = await clientes.updateOne(
            { _id: id },
            {
                $set: {
                    nombre_completo,
                    DUI,
                    telefono,
                    correo,
                    direccion
                },
                $push: {
                    "auditoria.modificaciones": {
                        fecha: new Date(),
                        usuario: "admin"
                    }
                }
            }
        );

        if (!resultado.matchedCount) {
            return res.status(404).json({ error: "Cliente no encontrado" });
        }

        res.json({ mensaje: "Cliente actualizado correctamente" });

    } catch (error) {
        responderError(res, error, "Error al actualizar cliente");
    }
});

// ELIMINAR CLIENTE

app.delete("/api/clientes/:id", async (req, res) => {
    try {
        const id = numero(req.params.id);

        if (!validarId(id)) {
            return res.status(400).json({ error: "ID inválido" });
        }

        const resultado = await clientes.deleteOne({ _id: id });

        if (!resultado.deletedCount) {
            return res.status(404).json({ error: "Cliente no encontrado" });
        }

        res.json({ mensaje: "Cliente eliminado correctamente" });

    } catch (error) {
        responderError(res, error, "Error al eliminar cliente");
    }
});

// =====================================
// CRUD DE REPARTIDORES
// =====================================

// CONSULTAR REPARTIDORES

app.get("/api/repartidores", async (req, res) => {
    try {
        const datos = await repartidores.find({}).sort({ _id: 1 }).toArray();
        res.json(datos);
    } catch (error) {
        responderError(res, error, "Error al consultar repartidores");
    }
});

// REGISTRAR REPARTIDOR

app.post("/api/repartidores", async (req, res) => {
    try {
        const { nombre, licencia, telefono, zonas_asignadas, activo } = req.body;

        if (!nombre || !licencia || !telefono ||
            !Array.isArray(zonas_asignadas) || zonas_asignadas.length === 0 ||
            typeof activo !== "boolean") {
            return res.status(400).json({
                error: "Complete todos los datos del repartidor"
            });
        }

        const existe = await repartidores.findOne({ licencia });

        if (existe) {
            return res.status(409).json({
                error: "La licencia ya está registrada"
            });
        }

        const id = await generarId(repartidores, 201);

        const nuevoRepartidor = {
            _id: id,
            nombre,
            licencia,
            telefono,
            zonas_asignadas,
            activo
        };

        await repartidores.insertOne(nuevoRepartidor);

        res.status(201).json({
            mensaje: "Repartidor registrado correctamente",
            repartidor: nuevoRepartidor
        });

    } catch (error) {
        responderError(res, error, "Error al registrar repartidor");
    }
});

// ACTUALIZAR REPARTIDOR

app.put("/api/repartidores/:id", async (req, res) => {
    try {
        const id = numero(req.params.id);

        if (!validarId(id)) {
            return res.status(400).json({ error: "ID inválido" });
        }

        const { nombre, licencia, telefono, zonas_asignadas, activo } = req.body;

        if (!nombre || !licencia || !telefono ||
            !Array.isArray(zonas_asignadas) || zonas_asignadas.length === 0 ||
            typeof activo !== "boolean") {
            return res.status(400).json({
                error: "Complete todos los datos del repartidor"
            });
        }

        const existe = await repartidores.findOne({
            licencia,
            _id: { $ne: id }
        });

        if (existe) {
            return res.status(409).json({
                error: "La licencia ya pertenece a otro repartidor"
            });
        }

        const resultado = await repartidores.updateOne(
            { _id: id },
            {
                $set: {
                    nombre,
                    licencia,
                    telefono,
                    zonas_asignadas,
                    activo
                }
            }
        );

        if (!resultado.matchedCount) {
            return res.status(404).json({
                error: "Repartidor no encontrado"
            });
        }

        res.json({ mensaje: "Repartidor actualizado correctamente" });

    } catch (error) {
        responderError(res, error, "Error al actualizar repartidor");
    }
});

// ELIMINAR REPARTIDOR

app.delete("/api/repartidores/:id", async (req, res) => {
    try {
        const id = numero(req.params.id);

        if (!validarId(id)) {
            return res.status(400).json({ error: "ID inválido" });
        }

        const resultado = await repartidores.deleteOne({ _id: id });

        if (!resultado.deletedCount) {
            return res.status(404).json({
                error: "Repartidor no encontrado"
            });
        }

        res.json({ mensaje: "Repartidor eliminado correctamente" });

    } catch (error) {
        responderError(res, error, "Error al eliminar repartidor");
    }
});

// =====================================
// CRUD DE ENVIOS
// =====================================

// CONSULTAR ENVIOS

app.get("/api/envios", async (req, res) => {
    try {
        const datos = await envios.find({}).sort({ _id: 1 }).toArray();
        res.json(datos);
    } catch (error) {
        responderError(res, error, "Error al consultar envíos");
    }
});

// REGISTRAR ENVIO

app.post("/api/envios", async (req, res) => {
    try {
        const {
            id_cliente,
            id_repartidor,
            codigo_rastreo,
            fecha_envio,
            direccion_destino,
            peso_paquete,
            costo_envio,
            estado
        } = req.body;

        const clienteId = numero(id_cliente);
        const repartidorId = numero(id_repartidor);
        const peso = numero(peso_paquete);
        const costo = numero(costo_envio);

        if (!validarId(clienteId) || !validarId(repartidorId) ||
            !codigo_rastreo || !validarObjeto(direccion_destino) ||
            !direccion_destino.departamento ||
            !direccion_destino.municipio ||
            !validarNumero(peso) || peso <= 0 ||
            !validarNumero(costo) || costo < 0 ||
            !["pendiente", "en ruta", "entregado"].includes(estado)) {
            return res.status(400).json({
                error: "Datos del envío inválidos"
            });
        }

        const cliente = await clientes.findOne({ _id: clienteId });
        const repartidor = await repartidores.findOne({ _id: repartidorId });

        if (!cliente || !repartidor) {
            return res.status(400).json({
                error: "El cliente o repartidor no existe"
            });
        }

        const existe = await envios.findOne({ codigo_rastreo });

        if (existe) {
            return res.status(409).json({
                error: "El código de rastreo ya existe"
            });
        }

        const id = await generarId(envios, 401);

        const nuevoEnvio = {
            _id: id,
            id_cliente: clienteId,
            codigo_rastreo,
            id_repartidor: repartidorId,
            fecha_envio: fecha_envio ? new Date(fecha_envio) : new Date(),
            direccion_destino,
            peso_paquete: peso,
            costo_envio: costo,
            estado,
            historial_estados: [{
                estado,
                fecha: new Date(),
                ubicacion: "Centro de recepción",
                comentario: "Registro inicial del envío"
            }]
        };

        await envios.insertOne(nuevoEnvio);

        res.status(201).json({
            mensaje: "Envío registrado correctamente",
            envio: nuevoEnvio
        });

    } catch (error) {
        responderError(res, error, "Error al registrar envío");
    }
});

// ACTUALIZAR ENVIO

app.put("/api/envios/:id", async (req, res) => {
    try {
        const id = numero(req.params.id);

        if (!validarId(id)) {
            return res.status(400).json({ error: "ID inválido" });
        }

        const {
            id_cliente,
            id_repartidor,
            codigo_rastreo,
            fecha_envio,
            direccion_destino,
            peso_paquete,
            costo_envio,
            estado
        } = req.body;

        const clienteId = numero(id_cliente);
        const repartidorId = numero(id_repartidor);
        const peso = numero(peso_paquete);
        const costo = numero(costo_envio);

        if (!validarId(clienteId) || !validarId(repartidorId) ||
            !codigo_rastreo || !validarObjeto(direccion_destino) ||
            !direccion_destino.departamento ||
            !direccion_destino.municipio ||
            !validarNumero(peso) || peso <= 0 ||
            !validarNumero(costo) || costo < 0 ||
            !["pendiente", "en ruta", "entregado"].includes(estado)) {
            return res.status(400).json({
                error: "Datos del envío inválidos"
            });
        }

        const cliente = await clientes.findOne({ _id: clienteId });
        const repartidor = await repartidores.findOne({ _id: repartidorId });

        if (!cliente || !repartidor) {
            return res.status(400).json({
                error: "El cliente o repartidor no existe"
            });
        }

        const existe = await envios.findOne({
            codigo_rastreo,
            _id: { $ne: id }
        });

        if (existe) {
            return res.status(409).json({
                error: "El código de rastreo ya existe"
            });
        }

        const anterior = await envios.findOne({ _id: id });

        if (!anterior) {
            return res.status(404).json({ error: "Envío no encontrado" });
        }

        const cambios = {
            id_cliente: clienteId,
            id_repartidor: repartidorId,
            codigo_rastreo,
            fecha_envio: fecha_envio ? new Date(fecha_envio): anterior.fecha_envio,
            direccion_destino,
            peso_paquete: peso,
            costo_envio: costo,
            estado
        };

        if (anterior.estado !== estado) {
            cambios.historial_estados = [
                ...(anterior.historial_estados || []),
                {
                    estado,
                    fecha: new Date(),
                    ubicacion: direccion_destino.municipio,
                    comentario: "Estado actualizado"
                }
            ];
        }

        await envios.updateOne(
            { _id: id },
            { $set: cambios }
        );

        res.json({ mensaje: "Envío actualizado correctamente" });

    } catch (error) {
        responderError(res, error, "Error al actualizar envío");
    }
});

// ELIMINAR ENVIO

app.delete("/api/envios/:id", async (req, res) => {
    try {
        const id = numero(req.params.id);

        if (!validarId(id)) {
            return res.status(400).json({ error: "ID inválido" });
        }

        const resultado = await envios.deleteOne({ _id: id });

        if (!resultado.deletedCount) {
            return res.status(404).json({ error: "Envío no encontrado" });
        }

        res.json({ mensaje: "Envío eliminado correctamente" });

    } catch (error) {
        responderError(res, error, "Error al eliminar envío");
    }
});

// =====================================
// BUSQUEDA 1: ENVIOS
// =====================================

app.get("/api/busquedas/envios", async (req, res) => {
    try {
        const filtro = {
            estado: { $in: ["pendiente", "en ruta"] }
        };

        if (req.query.estado) {
            if (!["pendiente", "en ruta"].includes(req.query.estado)) {
                return res.status(400).json({ error: "Estado inválido" });
            }

            filtro.estado = req.query.estado;
        }

        if (req.query.departamento) {
            filtro["direccion_destino.departamento"] = {
                $regex: req.query.departamento,
                $options: "i"
            };
        }

        if (req.query.costoMin || req.query.costoMax) {
            filtro.costo_envio = {};

            if (req.query.costoMin) {
                const minimo = numero(req.query.costoMin);

                if (!validarNumero(minimo) || minimo < 0) {
                    return res.status(400).json({ error: "Costo mínimo inválido" });
                }

                filtro.costo_envio.$gte = minimo;
            }

            if (req.query.costoMax) {
                const maximo = numero(req.query.costoMax);

                if (!validarNumero(maximo) || maximo < 0) {
                    return res.status(400).json({ error: "Costo máximo inválido" });
                }

                filtro.costo_envio.$lte = maximo;
            }
        }

        const datos = await envios.find(filtro).toArray();

        res.json(datos);

    } catch (error) {
        responderError(res, error, "Error en búsqueda de envíos");
    }
});

// =====================================
// BUSQUEDA 2: REPARTIDORES
// =====================================

app.get("/api/busquedas/repartidores", async (req, res) => {
    try {
        const departamento = req.query.departamento;
        const municipio = req.query.municipio;

        const disponibilidad = req.query.disponible === undefined
            ? true
            : req.query.disponible === "true";

        const filtroZonas = {};

        if (departamento) {
            filtroZonas["zonas_asignadas.departamento"] = {
                $regex: departamento,
                $options: "i"
            };
        }

        if (municipio) {
            filtroZonas["zonas_asignadas.municipios"] = {
                $regex: municipio,
                $options: "i"
            };
        }

        const pipeline = [
            {
                $lookup: {
                    from: "rutas",
                    localField: "_id",
                    foreignField: "id_repartidor_asignado",
                    as: "rutas"
                }
            },
            {
                $match: {
                    ...filtroZonas,
                    ...(disponibilidad
                        ? {
                            activo: true,
                            "rutas.disponible": true
                        }
                        : {
                            $or: [
                                { activo: false },
                                { "rutas.disponible": false }
                            ]
                        })
                }
            }
        ];

        const datos = await repartidores.aggregate(pipeline).toArray();

        res.json(datos);

    } catch (error) {
        responderError(res, error, "Error en búsqueda de repartidores");
    }
});

// =====================================
// BUSQUEDA 3: PAGOS
// =====================================

app.get("/api/busquedas/pagos", async (req, res) => {
    try {
        const filtro = {
            estado_pago: "pendiente"
        };

        if (req.query.estado) {
            if (!["pendiente", "aprobado"].includes(req.query.estado)) {
                return res.status(400).json({ error: "Estado de pago inválido" });
            }

            filtro.estado_pago = req.query.estado;
        }

        if (req.query.metodo_pago) {
            if (!["contra entrega", "efectivo", "tarjeta"].includes(req.query.metodo_pago)) {
                return res.status(400).json({ error: "Método de pago inválido" });
            }

            filtro.metodo_pago = req.query.metodo_pago;
        }

        if (req.query.montoMin || req.query.montoMax) {
            filtro.monto = {};

            if (req.query.montoMin) {
                const minimo = numero(req.query.montoMin);

                if (!validarNumero(minimo) || minimo < 0) {
                    return res.status(400).json({ error: "Monto mínimo inválido" });
                }

                filtro.monto.$gte = minimo;
            }

            if (req.query.montoMax) {
                const maximo = numero(req.query.montoMax);

                if (!validarNumero(maximo) || maximo < 0) {
                    return res.status(400).json({ error: "Monto máximo inválido" });
                }

                filtro.monto.$lte = maximo;
            }
        }

        const datos = await pagos.find(filtro).toArray();

        res.json(datos);

    } catch (error) {
        responderError(res, error, "Error en búsqueda de pagos");
    }
});

// =====================================
// BUSQUEDA 4: CLIENTES CON MAS ENVIOS
// =====================================

app.get("/api/busquedas/clientes-mayor-envios", async (req, res) => {
    try {
        const datos = await envios.aggregate([
            {
                $group: {
                    _id: "$id_cliente",
                    cantidad_envios: { $sum: 1 },
                    costo_acumulado: { $sum: "$costo_envio" }
                }
            },
            {
                $lookup: {
                    from: "clientes",
                    localField: "_id",
                    foreignField: "_id",
                    as: "cliente"
                }
            },
            {
                $unwind: "$cliente"
            },
            {
                $project: {
                    _id: 0,
                    id_cliente: "$_id",
                    nombre: "$cliente.nombre_completo",
                    telefono: "$cliente.telefono",
                    cantidad_envios: 1,
                    costo_acumulado: 1
                }
            },
            {
                $sort: {
                    cantidad_envios: -1,
                    costo_acumulado: -1
                }
            }
        ]).toArray();

        res.json(datos);

    } catch (error) {
        responderError(res, error, "Error en búsqueda de clientes");
    }
});

// =====================================
// BUSQUEDA 5: REPARTIDORES CON MAS ENTREGAS
// =====================================

app.get("/api/busquedas/repartidores-entregas", async (req, res) => {
    try {
        const minimo = req.query.minEntregas
            ? numero(req.query.minEntregas)
            : 1;

        if (!Number.isInteger(minimo) || minimo < 1) {
            return res.status(400).json({
                error: "La cantidad mínima debe ser un entero positivo"
            });
        }

        const datos = await envios.aggregate([
            {
                $match: {
                    estado: "entregado"
                }
            },
            {
                $group: {
                    _id: "$id_repartidor",
                    cantidad_entregas: { $sum: 1 }
                }
            },
            {
                $match: {
                    cantidad_entregas: { $gte: minimo }
                }
            },
            {
                $lookup: {
                    from: "repartidores",
                    localField: "_id",
                    foreignField: "_id",
                    as: "repartidor"
                }
            },
            {
                $unwind: "$repartidor"
            },
            {
                $project: {
                    _id: 0,
                    id_repartidor: "$_id",
                    nombre: "$repartidor.nombre",
                    telefono: "$repartidor.telefono",
                    cantidad_entregas: 1
                }
            },
            {
                $sort: {
                    cantidad_entregas: -1
                }
            }
        ]).toArray();

        res.json(datos);

    } catch (error) {
        responderError(res, error, "Error en búsqueda de entregas");
    }
});

// =====================================
// INICIAR SERVIDOR
// =====================================

iniciarServidor();
