from channels.generic.websocket import AsyncJsonWebsocketConsumer


class WalletEventsConsumer(AsyncJsonWebsocketConsumer):
    """
    Role-isolated WebSocket consumer.
    Group membership is strictly assigned from the authenticated backend User
    during WebSocket handshake; clients cannot subscribe to arbitrary groups.
    """

    async def connect(self):
        user = self.scope.get('user')
        ws_group = self.scope.get('ws_group')

        if not user or not getattr(user, 'is_authenticated', False) or not user.is_active or not ws_group:
            await self.close(code=4001)
            return

        self.ws_group = ws_group
        await self.channel_layer.group_add(self.ws_group, self.channel_name)
        await self.accept()
        await self.send_json({
            'event': 'connection.ready',
            'data': {'role': user.role},
        })

    async def disconnect(self, close_code):
        ws_group = getattr(self, 'ws_group', None)
        if ws_group:
            await self.channel_layer.group_discard(ws_group, self.channel_name)

    async def receive_json(self, content, **kwargs):
        action = content.get('action') if isinstance(content, dict) else None
        if action == 'ping':
            await self.send_json({'event': 'pong', 'data': {}})
        # Ignore any group subscription attempts from clients

    async def wallet_event(self, event):
        await self.send_json(event['payload'])

