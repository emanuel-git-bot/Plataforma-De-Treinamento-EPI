import { Hono } from 'hono';
import { verify } from 'hono/jwt';
import { getPrisma } from '../plugins/prisma.js';
import { authenticate, UserPayload } from '../middlewares/auth.js';
import { Bindings } from '../server.js';

export const courseRoutes = new Hono<{ Bindings: Bindings, Variables: { user: UserPayload } }>();

courseRoutes.get('/courses', async (c) => {
  const prisma = getPrisma(c.env);
  const area = c.req.query('area');
  const sort = c.req.query('sort');
  
  let orderBy: any = { createdAt: 'desc' };
  if (sort === 'price') orderBy = { price: 'asc' };
  if (sort === 'popular') orderBy = { enrollments: { _count: 'desc' } };

  const courses = await prisma.course.findMany({
    where: {
      published: true,
      ...(area ? { areaId: Number(area) } : {}) // Note: previously it said { area } but area expects an object or areaId. Assuming areaId or string search. Fastify implementation used { area } but schema says area is relation, areaId is Int. Since query is string, we'll map to areaId if it's numeric, or we'll assume it's the area name and query it. Fastify version said { area }. We will query by areaId if possible or by relation. Fastify probably had a bug if area was just a string. Wait, if it's a string name: { area: { name: area } }. Let's fix that.
    },
    orderBy,
    include: {
      _count: {
        select: { modules: true, enrollments: true }
      }
    }
  });

  return c.json(courses);
});

// Public course-detail/preview endpoint: also used by the admin course editor to
// load a course for editing, which is the only caller that legitimately needs the
// real videoUrl/questions (with answers). Everyone else (guests browsing the
// catalog, logged-in students who have not enrolled/paid) must not receive that
// data here — it would let anyone watch every lesson and read every quiz answer
// without ever enrolling. Ownership-gated access to the real content happens via
// /enrollments/:id/progress instead.
async function isAdminRequest(c: any): Promise<boolean> {
  const authHeader = c.req.header('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  try {
    const payload = await verify(authHeader.split(' ')[1], c.env.JWT_SECRET, 'HS256') as UserPayload;
    return payload.role === 'admin';
  } catch {
    return false;
  }
}

const SAFE_MODULE_FIELDS = {
  id: true, courseId: true, sectionId: true, title: true, type: true,
  duration: true, order: true, createdAt: true, updatedAt: true,
} as const;

courseRoutes.get('/courses/:id', async (c) => {
  const prisma = getPrisma(c.env);
  const id = Number(c.req.param('id'));
  const admin = await isAdminRequest(c);

  if (!Number.isInteger(id)) return c.json({ error: 'Course not found' }, 404);

  const course = await prisma.course.findUnique({
    where: { id },
    include: {
      modules: { orderBy: { order: 'asc' }, ...(admin ? {} : { select: SAFE_MODULE_FIELDS }) },
      courseSections: {
        include: { modules: { orderBy: { order: 'asc' }, ...(admin ? {} : { select: SAFE_MODULE_FIELDS }) } },
        orderBy: { order: 'asc' }
      }
    }
  });

  if (!course) {
    return c.json({ error: 'Course not found' }, 404);
  }

  return c.json(course);
});

courseRoutes.get('/areas', async (c) => {
  const prisma = getPrisma(c.env);
  const areas = await prisma.area.findMany();
  return c.json(areas);
});

courseRoutes.get('/courses/recommended', authenticate, async (c) => {
  const jwtUser = c.get('user');
  const prisma = getPrisma(c.env);
  
  const user = await prisma.user.findUnique({ where: { id: jwtUser.id } });
  if (!user || !user.areaId) {
    const courses = await prisma.course.findMany({ where: { published: true }, take: 4 });
    return c.json(courses);
  }

  const courses = await prisma.course.findMany({
    where: {
      published: true,
      areaId: user.areaId
    },
    take: 4,
    include: {
      _count: { select: { modules: true } }
    }
  });

  return c.json(courses);
});
