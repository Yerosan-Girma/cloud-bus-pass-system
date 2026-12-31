import { Op } from 'sequelize';
import {
  User,
  BusOperator,
  Bus,
  Route,
  Trip,
  Booking,
  BookingSeat,
  Ticket,
  Payment,
  BusPass,
  BusPassPlan,
  TicketValidation,
  AuditLog,
  Refund,
  FareRule,
  FareVersion,
  Station,
  TransactionalOutboxEvent
} from '../../models/index.js';
import { BOOKING_STATUS } from '../../constants/index.js';
import { sqsService } from '../../integrations/aws/sqs.service.js';
import { s3Service } from '../../integrations/aws/s3.service.js';
import { checkDatabaseConnection } from '../../config/database.js';
import { checkLocalStackStatus } from '../../config/aws.js';
import { env } from '../../config/environment.js';
import { outboxRelay } from '../../events/outboxRelay.js';
import { generateId } from '../../utils/generateId.js';

export class AdminDashboardService {
  async getDashboardMetrics() {
    const [
      totalUsers,
      activeOperators,
      registeredBuses,
      activeRoutes,
      scheduledTrips,
      totalBookings,
      confirmedBookings,
      failedPayments,
      pendingRefunds,
      succeededPayments,
      allValidations,
      fraudScans,
      tamperAudits,
      outboxRows,
      recentFailedOutbox,
      farePolicies,
      dbHealth,
      localStackHealth
    ] = await Promise.all([
      User.count(),
      BusOperator.count({ where: { status: 'ACTIVE' } }),
      Bus.count(),
      Route.count({ where: { isActive: true } }),
      Trip.count({ where: { status: { [Op.in]: ['SCHEDULED', 'BOARDING'] } } }),
      Booking.count(),
      Booking.count({ where: { status: 'CONFIRMED' } }),
      Payment.count({ where: { status: 'FAILED' } }),
      Refund.count({ where: { status: { [Op.in]: ['REQUESTED', 'APPROVED'] } } }),
      Payment.findAll({
        where: { status: 'SUCCEEDED' },
        attributes: ['amountMinor', 'currency']
      }),
      TicketValidation.findAll({
        attributes: ['validationResult']
      }),
      TicketValidation.findAll({
        where: { validationResult: { [Op.in]: ['ALREADY_USED', 'INVALID', 'REVOKED', 'EXPIRED'] } },
        order: [['validatedAt', 'DESC']],
        limit: 15
      }),
      AuditLog.findAll({
        where: {
          action: {
            [Op.in]: ['PAYMENT_AMOUNT_TAMPER_DETECTED', 'WEBHOOK_SIGNATURE_INVALID', 'LATE_PAYMENT_RECONCILED']
          }
        },
        order: [['createdAt', 'DESC']],
        limit: 15
      }),
      TransactionalOutboxEvent.findAll({
        attributes: ['status']
      }),
      TransactionalOutboxEvent.findAll({
        where: { status: { [Op.in]: ['FAILED', 'RETRYING'] } },
        order: [['updatedAt', 'DESC']],
        limit: 20
      }),
      FareRule.findAll({
        include: [
          { model: BusOperator, as: 'operator', attributes: ['id', 'name', 'code'] },
          {
            model: Route,
            as: 'route',
            include: [
              { model: Station, as: 'originStation', attributes: ['city', 'name'] },
              { model: Station, as: 'destinationStation', attributes: ['city', 'name'] }
            ]
          },
          { model: FareVersion, as: 'versions', where: { effectiveTo: null }, required: false }
        ]
      }),
      checkDatabaseConnection(),
      checkLocalStackStatus()
    ]);

    const totalRevenueMinor = succeededPayments.reduce((sum, p) => sum + Number(p.amountMinor), 0);

    const validationStats = { VALID: 0, ALREADY_USED: 0, EXPIRED: 0, REVOKED: 0, INVALID: 0, WRONG_TRIP: 0 };
    for (const v of allValidations) {
      validationStats[v.validationResult] = (validationStats[v.validationResult] || 0) + 1;
    }

    const outboxStats = { PENDING: 0, RETRYING: 0, PROCESSING: 0, PUBLISHED: 0, FAILED: 0 };
    for (const row of outboxRows) {
      outboxStats[row.status] = (outboxStats[row.status] || 0) + 1;
    }

    const queueNames = [
      env.aws.sqsBookingQueueName,
      env.aws.sqsBookingDlqName,
      env.aws.sqsNotificationQueueName,
      env.aws.sqsNotificationDlqName
    ];

    const queueStatus = [];
    for (const qName of queueNames) {
      try {
        queueStatus.push(await sqsService.getQueueMetrics(qName));
      } catch (err) {
        queueStatus.push({ queueName: qName, error: err.message, visibleMessages: null });
      }
    }

    const now = new Date();
    const fourteenDaysAgo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 13));

    const [recentBookings, recentSucceededPayments, allConfirmedBookings, recentTransactions] = await Promise.all([
      Booking.findAll({
        where: { createdAt: { [Op.gte]: fourteenDaysAgo } },
        attributes: ['id', 'status', 'createdAt'],
        raw: true
      }),
      Payment.findAll({
        where: { status: 'SUCCEEDED', createdAt: { [Op.gte]: fourteenDaysAgo } },
        attributes: ['amountMinor', 'paidAt', 'createdAt'],
        raw: true
      }),
      Booking.findAll({
        where: { status: BOOKING_STATUS.CONFIRMED },
        attributes: ['id', 'seatCount', 'totalAmountMinor', 'currency'],
        include: [
          {
            model: Trip,
            as: 'trip',
            attributes: ['id', 'operatorId', 'routeId'],
            include: [
              { model: BusOperator, as: 'operator', attributes: ['id', 'name', 'code'] },
              {
                model: Route,
                as: 'route',
                attributes: ['id', 'name', 'routeCode'],
                include: [
                  { model: Station, as: 'originStation', attributes: ['city', 'code'] },
                  { model: Station, as: 'destinationStation', attributes: ['city', 'code'] }
                ]
              }
            ]
          }
        ]
      }),
      Payment.findAll({
        limit: 10,
        order: [['createdAt', 'DESC']],
        attributes: [
          'id',
          'paymentReference',
          'provider',
          'status',
          'amountMinor',
          'currency',
          'paidAt',
          'createdAt'
        ],
        include: [
          { model: User, as: 'user', attributes: ['id', 'fullName', 'email'] },
          { model: Booking, as: 'booking', attributes: ['id', 'bookingReference', 'status'] },
          { model: BusPass, as: 'busPass', attributes: ['id', 'passReference', 'status'] }
        ]
      })
    ]);

    const trendMap = new Map();
    for (let i = 0; i < 14; i += 1) {
      const day = new Date(Date.UTC(fourteenDaysAgo.getUTCFullYear(), fourteenDaysAgo.getUTCMonth(), fourteenDaysAgo.getUTCDate() + i));
      const isoDate = day.toISOString().slice(0, 10);
      trendMap.set(isoDate, {
        date: isoDate,
        name: isoDate.slice(5),
        bookings: 0,
        confirmedBookings: 0,
        revenueMinor: 0
      });
    }
    for (const b of recentBookings) {
      const key = new Date(b.createdAt).toISOString().slice(0, 10);
      const entry = trendMap.get(key);
      if (entry) {
        entry.bookings += 1;
        if (b.status === BOOKING_STATUS.CONFIRMED) entry.confirmedBookings += 1;
      }
    }
    for (const p of recentSucceededPayments) {
      const key = new Date(p.paidAt || p.createdAt).toISOString().slice(0, 10);
      const entry = trendMap.get(key);
      if (entry) {
        entry.revenueMinor += Number(p.amountMinor || 0);
      }
    }

    const routeAgg = new Map();
    const operatorAgg = new Map();
    for (const cb of allConfirmedBookings) {
      const trip = cb.trip;
      const route = trip?.route;
      const op = trip?.operator;
      const amount = Number(cb.totalAmountMinor || 0);
      const seats = Number(cb.seatCount || 0);

      if (route?.id) {
        const cur = routeAgg.get(route.id) || {
          routeId: route.id,
          routeCode: route.routeCode,
          routeName:
            route.originStation?.city && route.destinationStation?.city
              ? `${route.originStation.city} -> ${route.destinationStation.city}`
              : route.name,
          confirmedBookings: 0,
          seatsSold: 0,
          revenueMinor: 0,
          currency: cb.currency || env.defaultCurrency
        };
        cur.confirmedBookings += 1;
        cur.seatsSold += seats;
        cur.revenueMinor += amount;
        routeAgg.set(route.id, cur);
      }

      if (op?.id) {
        const curOp = operatorAgg.get(op.id) || {
          operatorId: op.id,
          operatorName: op.name,
          operatorCode: op.code,
          confirmedBookings: 0,
          seatsSold: 0,
          revenueMinor: 0,
          currency: cb.currency || env.defaultCurrency
        };
        curOp.confirmedBookings += 1;
        curOp.seatsSold += seats;
        curOp.revenueMinor += amount;
        operatorAgg.set(op.id, curOp);
      }
    }

    return {
      overview: {
        totalUsers,
        activeOperators,
        registeredBuses,
        activeRoutes,
        scheduledTrips,
        totalBookings,
        confirmedBookings,
        failedPayments,
        pendingRefunds,
        totalRevenueMinor,
        currency: succeededPayments[0]?.currency || env.defaultCurrency
      },
      validationStats,
      fraudAlerts: {
        suspiciousScans: fraudScans,
        securityAudits: tamperAudits
      },
      farePolicies,
      trends: Array.from(trendMap.values()),
      routePerformance: Array.from(routeAgg.values())
        .sort((a, b) => b.revenueMinor - a.revenueMinor)
        .slice(0, 8),
      operatorPerformance: Array.from(operatorAgg.values())
        .sort((a, b) => b.revenueMinor - a.revenueMinor)
        .slice(0, 8),
      recentTransactions,
      systemHealth: {
        postgres: dbHealth,
        localstack: localStackHealth,
        outboxStats,
        recentFailedOutbox,
        queueStatus
      }
    };
  }

  async _paginateRecords(model, { where = {}, include = [], attributes = undefined, page = 1, limit = 20, order = [['createdAt', 'DESC']], subQuery = undefined } = {}) {
    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));
    const offset = (pageNum - 1) * limitNum;

    const queryOptions = {
      where,
      include,
      distinct: true,
      limit: limitNum,
      offset,
      order
    };
    if (attributes) queryOptions.attributes = attributes;
    if (subQuery !== undefined) queryOptions.subQuery = subQuery;

    const { rows, count } = await model.findAndCountAll(queryOptions);
    return {
      items: rows,
      meta: {
        total: count,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(count / limitNum) || 1
      }
    };
  }

  async listBookings({ page = 1, limit = 20, status = null, search = null } = {}) {
    const where = {};
    if (status) where.status = status;
    if (search && String(search).trim()) {
      const term = `%${String(search).trim()}%`;
      where[Op.or] = [
        { bookingReference: { [Op.iLike]: term } },
        { passengerName: { [Op.iLike]: term } },
        { passengerEmail: { [Op.iLike]: term } },
        { passengerPhone: { [Op.iLike]: term } }
      ];
    }

    return this._paginateRecords(Booking, {
      where,
      page,
      limit,
      include: [
        { model: User, as: 'user', attributes: ['id', 'fullName', 'email', 'phone'] },
        {
          model: Trip,
          as: 'trip',
          include: [
            { model: BusOperator, as: 'operator', attributes: ['id', 'name', 'code'] },
            { model: Bus, as: 'bus', attributes: ['id', 'plateNumber', 'model'] },
            {
              model: Route,
              as: 'route',
              include: [
                { model: Station, as: 'originStation', attributes: ['id', 'name', 'city', 'code'] },
                { model: Station, as: 'destinationStation', attributes: ['id', 'name', 'city', 'code'] }
              ]
            }
          ]
        },
        { model: BookingSeat, as: 'bookingSeats', attributes: ['id', 'seatNumber', 'unitFareMinor', 'isActiveLock'] },
        { model: Payment, as: 'payments', attributes: ['id', 'paymentReference', 'provider', 'status', 'amountMinor', 'currency'] },
        {
          model: Ticket,
          as: 'tickets',
          attributes: { exclude: ['tokenId', 'qrTokenHash'] }
        }
      ]
    });
  }

  async listTickets({ page = 1, limit = 20, status = null, search = null } = {}) {
    const where = {};
    if (status) where.status = status;
    if (search && String(search).trim()) {
      const term = `%${String(search).trim()}%`;
      where[Op.or] = [
        { ticketReference: { [Op.iLike]: term } },
        { passengerName: { [Op.iLike]: term } },
        { seatNumber: { [Op.iLike]: term } }
      ];
    }

    return this._paginateRecords(Ticket, {
      where,
      page,
      limit,
      attributes: { exclude: ['tokenId', 'qrTokenHash'] },
      include: [
        { model: User, as: 'user', attributes: ['id', 'fullName', 'email'] },
        { model: Booking, as: 'booking', attributes: ['id', 'bookingReference', 'status', 'totalAmountMinor', 'currency'] },
        {
          model: Trip,
          as: 'trip',
          include: [
            { model: BusOperator, as: 'operator', attributes: ['id', 'name', 'code'] },
            { model: Bus, as: 'bus', attributes: ['id', 'plateNumber', 'model'] },
            {
              model: Route,
              as: 'route',
              include: [
                { model: Station, as: 'originStation', attributes: ['id', 'name', 'city', 'code'] },
                { model: Station, as: 'destinationStation', attributes: ['id', 'name', 'city', 'code'] }
              ]
            }
          ]
        }
      ]
    });
  }

  async listPayments({ page = 1, limit = 20, status = null, provider = null, search = null } = {}) {
    const where = {};
    if (status) where.status = status;
    if (provider) where.provider = { [Op.iLike]: String(provider).trim() };
    if (search && String(search).trim()) {
      const term = `%${String(search).trim()}%`;
      where[Op.or] = [
        { paymentReference: { [Op.iLike]: term } },
        { providerTransactionRef: { [Op.iLike]: term } }
      ];
    }

    return this._paginateRecords(Payment, {
      where,
      page,
      limit,
      include: [
        { model: User, as: 'user', attributes: ['id', 'fullName', 'email'] },
        { model: Booking, as: 'booking', attributes: ['id', 'bookingReference', 'status', 'tripId'] },
        { model: BusPass, as: 'busPass', attributes: ['id', 'passReference', 'status'] }
      ]
    });
  }

  async listPasses({ page = 1, limit = 20, status = null, search = null } = {}) {
    const where = {};
    if (status) where.status = status;
    if (search && String(search).trim()) {
      const term = `%${String(search).trim()}%`;
      where[Op.or] = [
        { passReference: { [Op.iLike]: term } },
        { '$user.full_name$': { [Op.iLike]: term } },
        { '$user.email$': { [Op.iLike]: term } }
      ];
    }

    return this._paginateRecords(BusPass, {
      where,
      page,
      limit,
      subQuery: false,
      attributes: { exclude: ['tokenId', 'qrTokenHash'] },
      include: [
        { model: User, as: 'user', attributes: ['id', 'fullName', 'email'] },
        {
          model: BusPassPlan,
          as: 'plan',
          include: [
            { model: BusOperator, as: 'operator', attributes: ['id', 'name', 'code'] },
            {
              model: Route,
              as: 'route',
              include: [
                { model: Station, as: 'originStation', attributes: ['id', 'name', 'city', 'code'] },
                { model: Station, as: 'destinationStation', attributes: ['id', 'name', 'city', 'code'] }
              ]
            }
          ]
        }
      ]
    });
  }

  async retryFailedOutbox() {
    return outboxRelay.retryFailedEvents();
  }

  async exportSummaryReport(adminUser, format = 'json') {
    const metrics = await this.getDashboardMetrics();
    const isCsv = format === 'csv';
    const contentType = isCsv ? 'text/csv' : 'application/json';
    const key = `exports/${adminUser.id}/${generateId('report')}.${isCsv ? 'csv' : 'json'}`;

    const body = isCsv
      ? [
          'metric,value',
          ...Object.entries(metrics.overview).map(([k, v]) => `${k},${v}`)
        ].join('\n')
      : JSON.stringify(metrics, null, 2);

    await s3Service.putObject({
      bucket: env.aws.s3TicketBucket,
      key,
      body,
      contentType
    });

    const downloadUrl = await s3Service.createPresignedDownloadUrl({
      bucket: env.aws.s3TicketBucket,
      key,
      expiresIn: 300
    });

    return { key, format, downloadUrl, expiresInSeconds: 300 };
  }
}

export const adminDashboardService = new AdminDashboardService();
