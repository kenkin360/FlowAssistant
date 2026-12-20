var Conversation=Function.extend(Object, function () {
	var _=this(Conversation);
	Conversation=_[Conversation];

	function Conversation(getImageService, getVideoService, createArtwork, invokeUi) {
		_['base'].apply(this, arguments);
		let $this=_(this);
		$this.m_getImageService=getImageService;
		$this.m_getVideoService=getVideoService;
		$this.m_createArtwork=createArtwork;
		$this.m_invokeUi=invokeUi;
		$this.m_disposed=false;
		$this.m_debugger=new Debugger();
		$this.m_messages=[];
		$this.m_participants=new Set();
		$this.m_listeners=new Set();
		$this.m_turns=new Map();
		$this.m_waiting=new Map();
		$this.m_ready=null;
	}

	_['public'].AddParticipant=function (participant) {
		(_(this).m_participants).add(participant);
	};

	_['public'].GetParticipant=function () {
		return (_(this).m_participants).values().next().value;
	};

	_['public'].GetDebugger=function () {
		return _(this).m_debugger;
	};

	_['public'].GetMessages=function () {
		return _(this).m_messages;
	};

	_['public'].Invoke=async function (name, args, previous) {
		let $this=_(this);
		if (true===name.startsWith('Workspace.')) {
			return $this.m_invokeUi(name, args, this);
		}
		if (null!=args?.TargetId) {
			$this.m_invokeUi('Workspace.SelectTarget', args.TargetId, this);
		}
		let artwork=_(this).GetLiveArtwork(this);
		let selected=artwork?.GetActiveMedia()??null;
		let image=selected instanceof Media.Image?await artwork.GetLegacyMedia(selected):null;
		let current=previous??artwork?.GetCurrentMedia()??null;
		let imageService=$this.m_getImageService();
		let artifact=await _(this).GetArtifact(current, selected, image, artwork, imageService);
		let input={image, artifact};
		let value=await _(this).InvokeFeature(this, name, args, selected, input, imageService);
		value=await imageService.CompleteInvocation(value, input, name);
		if (true===$this.m_disposed) {
			return null;
		}
		_(this).AttachResult(this, value, artwork, imageService);
		return value;
	};

	_['protected'].GetLiveArtwork=function (conversation) {
		let artwork=conversation.TargetArtwork;
		if (true===artwork?.IsDisposed()) {
			conversation.TargetArtwork=null;
			conversation.IsTargetPinned=false;
			return null;
		}
		return artwork;
	};

	_['protected'].GetArtifact=async function (current, selected, image, artwork, imageService) {
		let media=current instanceof Media?current:imageService.GetAttachment(current);
		if (media===selected) {
			return image;
		}
		if (null!=media) {
			return null!=artwork?await artwork.GetLegacyMedia(media):media;
		}
		return current;
	};

	_['protected'].InvokeFeature=async function (conversation, name, args, selected, input, imageService) {
		if (name==='ImageService.Generate') {
			return await imageService.Generate(args, selected);
		}
		if (name==='VideoService.Generate') {
			return await (_(this).m_getVideoService()).Generate(args, selected);
		}
		let parts=name.split('.');
		let type=parts.at(-2);
		let method=parts.at(-1);
		let target=(TypeLoader.Default).GetDeclaration(type);
		if (type==='Conversation') {
			target=conversation;
		}
		if (type==='Debugger') {
			target=conversation.GetDebugger();
		}
		if (type==='TypeLoader') {
			target=TypeLoader.Default;
		}
		if (false===(target?.[method] instanceof Function)) {
			ThrowHelper.Throw('Method not found: '+name);
		}
		return await target[method](args, input);
	};

	_['protected'].AttachResult=function (conversation, value, artwork, imageService) {
		let attachment=imageService.GetAttachment(value);
		if (null==attachment) {
			return;
		}
		if (null===artwork) {
			artwork=_(this).m_createArtwork();
			conversation.TargetArtwork=artwork;
			_(this).m_invokeUi('Workspace.ShowArtwork', artwork, conversation);
		}
		artwork.Add(attachment);
	};

	_['protected'].Add=function (sender, text, attachment) {
		let message=new Message(`${sender}_${Date.now()}_${Math.random()}`, sender, text, new Date(), attachment);
		_(this).m_messages=[..._(this).m_messages, message];
		return message;
	};

	_['public'].Clear=function () {
		let count=(_(this).m_messages).length;
		_(this).m_messages=[];
		_(this).Notify();
		return count;
	};

	_['public'].IsConsulting=function () {
		return (_(this).m_turns).size>0;
	};

	_['public'].Subscribe=function (listener) {
		let $this=_(this);
		($this.m_listeners).add(listener);
		try {
			listener();
		}
		catch (error) {
			ThrowHelper.Report(error, 'subscriberFailed', undefined, this.GetDebugger());
		}
		return () => ($this.m_listeners).delete(listener);
	};

	_['protected'].Notify=function () {
		for (let listener of _(this).m_listeners) {
			try {
				listener();
			}
			catch (error) {
				ThrowHelper.Report(error, 'subscriberFailed', undefined, this.GetDebugger());
			}
		}
	};

	_['public'].Publish=function (sender, text, attachment) {
		let message=_(this).Add(sender, text, attachment);
		_(this).Notify();
		return message;
	};

	_['protected'].PublishResponse=function (participant, response, attachment) {
		if (true===_(this).m_disposed) {
			return;
		}
		if (null==response) {
			return;
		}
		if (null==response.Reply) {
			if (null==attachment) {
				return;
			}
		}
		this.Publish(participant.Name, response.Reply??'', attachment);
	};

	_['public'].Stop=function (participant) {
		let turns=_(this).m_turns;
		if (null!=participant) {
			_(this).StopParticipant(participant);
		}
		else {
			for (let recipient of turns.keys()) {
				_(this).StopParticipant(recipient);
			}
			(_(this).m_waiting).clear();
		}
		_(this).Notify();
	};

	_['protected'].StopParticipant=function (participant) {
		for (let turn of (_(this).m_turns).get(participant)??[]) {
			turn.abort();
		}
		(_(this).m_turns).delete(participant);
		(_(this).m_waiting).delete(participant);
	};

	_['public'].Dispose=function () {
		this.Stop();
		let $this=_(this);
		$this.m_disposed=true;
		($this.m_participants).clear();
		($this.m_listeners).clear();
		$this.m_messages=[];
		this.TargetArtwork=null;
		this.IsTargetPinned=false;
	};

	_['public'].Receive=function (sender, value, attachment, participant) {
		let $this=_(this);
		if (true===$this.m_disposed) {
			return Promise.resolve();
		}
		let message=value??'';
		let recipient=participant??this.GetParticipant();
		if ((''===message)||(null==recipient)) {
			return Promise.resolve();
		}
		let turn=new AbortController();
		let turns=($this.m_turns).get(recipient);
		if (null==turns) {
			turns=new Set();
			($this.m_turns).set(recipient, turns);
		}
		turns.add(turn);
		let received=this.Publish(sender, message, attachment);
		let previous=($this.m_waiting).get(recipient)??Promise.resolve();
		let work=previous.then(() => _(this).ProcessTurn(recipient, received, turn))
			.catch((error) => _(this).ReportTurnError(error, turn))
			.finally(() => _(this).CompleteTurn(recipient, turn, turns, work));
		($this.m_waiting).set(recipient, work);
		return work;
	};

	_['protected'].ProcessTurn=async function (recipient, received, turn) {
		await _(this).m_ready;
		if (true===(turn.signal).aborted) {
			return;
		}
		let history=this.GetMessages();
		let index=history.indexOf(received);
		let messages=index<0?history:history.filter((entry, position) => (position<=index)||(entry.Sender===recipient.Name));
		await recipient.Process(received, messages, turn, (response, resultAttachment) => _(this).PublishResponse(recipient, response, resultAttachment));
	};

	_['protected'].ReportTurnError=function (error, turn) {
		if (false===(turn.signal).aborted) {
			ThrowHelper.Report(error, 'conversationError', undefined, this.GetDebugger());
		}
	};

	_['protected'].CompleteTurn=function (recipient, turn, turns, work) {
		let $this=_(this);
		turns.delete(turn);
		if (0===turns.size) {
			if (($this.m_turns).get(recipient)===turns) {
				($this.m_turns).delete(recipient);
			}
		}
		if (($this.m_waiting).get(recipient)===work) {
			($this.m_waiting).delete(recipient);
		}
		$this.Notify();
	};

	_['public'].Start=function (language) {
		let $this=_(this);
		if (null==$this.m_ready) {
			$this.m_ready=$this.Initialize(language);
		}
		return $this.m_ready;
	};

	_['protected'].Initialize=async function (language) {
		let participant=this.GetParticipant();
		if (undefined===participant) {
			return;
		}
		try {
			let previous=this.GetMessages().length;
			await participant.Start(language, null
				, (response) => _(this).PublishResponse(participant, response)
				, (response, result) => _(this).PublishInitialResponse(participant, response, result, previous));
		}
		catch (error) {
			ThrowHelper.Report(error, 'conversationError', undefined, this.GetDebugger());
		}
	};

	_['protected'].PublishInitialResponse=function (participant, response, result, previous) {
		if (0!==previous) {
			return;
		}
		if (true===this.GetMessages().slice(previous).some((entry) => entry.Sender!==participant.Name)) {
			return;
		}
		_(this).PublishResponse(participant, response, result);
	};

	_['public'].ReportResult=function (participant, event, value) {
		let $this=_(this);
		if (true===$this.m_disposed) {
			return;
		}
		let previous=($this.m_waiting).get(participant)??Promise.resolve();
		let work=previous.then(() => $this.m_ready).then(() => $this.ProcessNotification(participant, event, value))
			.catch((error) => ThrowHelper.Report(error, 'conversationError', undefined, this.GetDebugger())).finally(() => {
				if (($this.m_waiting).get(participant)===work) {
					($this.m_waiting).delete(participant);
				}
			});
		($this.m_waiting).set(participant, work);
	};

	_['protected'].ProcessNotification=async function (participant, event, value) {
		await participant.Notify(event, value, this.GetMessages(), null
			, (response) => _(this).PublishResponse(participant, response)
			, (response, result) => _(this).PublishResponse(participant, response, result??value));
	};

	_['public'].TargetArtwork=null;
	_['public'].IsTargetPinned=false;

	_['protected'].m_getImageService=null;
	_['protected'].m_getVideoService=null;
	_['protected'].m_createArtwork=null;
	_['protected'].m_invokeUi=null;
	_['protected'].m_disposed=false;
	_['protected'].m_debugger=null;
	_['protected'].m_messages=null;
	_['protected'].m_participants=null;
	_['protected'].m_listeners=null;
	_['protected'].m_turns=null;
	_['protected'].m_waiting=null;
	_['protected'].m_ready=null;
});
