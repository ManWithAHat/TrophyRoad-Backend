export function successResponse(res, data, statusCode = 200) {
  return res.status(statusCode).json({ data });
}

export function listResponse(res, data) {
  return res.status(200).json({ data, count: data.length });
}

export function notFound(res, entity = 'Resource') {
  return res.status(404).json({ error: true, message: `${entity} not found`, status: 404 });
}

export function forbidden(res) {
  return res.status(403).json({ error: true, message: 'Forbidden', status: 403 });
}
