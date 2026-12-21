var Participant=Function.extend(Object, function () {
	var _=this(Participant);
	Participant=_[Participant];

	function Participant(name) {
		_['base'].apply(this, arguments);
		this.Name=name;
	}

	_['public'].Process=function (message, messages, turn, reply) {
		(ThrowHelper.Throw).call(Debugger.Default, 'Participant.Process must be implemented.');
	};

	_['public'].Start=function () {
		return Promise.resolve();
	};

	_['public'].Notify=function () {
		return Promise.resolve();
	};

	_['public'].Name=null;
});
